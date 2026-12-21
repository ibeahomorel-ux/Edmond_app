---
name: audit-configuration-et-dependances
description: Audit de la configuration de déploiement et des dépendances du backend Espace Pro — réglages Django de production, CORS, HTTPS/HSTS, secrets, base de données, journaux, administration, Docker/CI, pip-audit/bandit. À utiliser avant toute mise en production et à chaque changement de configuration ou de dépendance.
---

# Audit de configuration, secrets et dépendances

Référence : `SEC-21` à `SEC-30`.

## 1. Réglages Django (fichier `config/settings/prod.py`)
```bash
python manage.py check --deploy --settings=config.settings.prod     # aucun avertissement toléré
python - <<'PY'
import django, os
os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings.prod"; django.setup()
from django.conf import settings as s
for k in ["DEBUG","ALLOWED_HOSTS","SECURE_SSL_REDIRECT","SECURE_HSTS_SECONDS","SESSION_COOKIE_SECURE","CSRF_COOKIE_SECURE",
          "SECURE_CONTENT_TYPE_NOSNIFF","X_FRAME_OPTIONS","CORS_ALLOWED_ORIGINS","CORS_ALLOW_ALL_ORIGINS","CORS_ALLOW_CREDENTIALS",
          "ADMIN_URL","PASSWORD_HASHERS","DATA_UPLOAD_MAX_MEMORY_SIZE"]:
    print(k, "=", getattr(s, k, "<absent>") if k not in ("PASSWORD_HASHERS",) else s.PASSWORD_HASHERS[0])
PY
```
Attendus : `DEBUG=False` · `ALLOWED_HOSTS` explicite (jamais `*`) · HSTS ≥ 1 an · cookies `Secure` · `CORS_ALLOW_ALL_ORIGINS` faux, origines exactes en HTTPS · `CORS_ALLOW_HEADERS` limité · Argon2 en tête · `ADMIN_URL` ≠ `admin/` · Browsable API et Swagger absents (`/api/schema/` protégé) · renderer JSON seul.
Tester les en-têtes réels : `curl -sI https://api…/api/etablissement/` → `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, **pas** de `Server: gunicorn/x.y` verbeux ni de `X-Powered-By`.

## 2. Secrets
- [ ] `.env` non versionné (`git ls-files | grep -i env`) ; `.env.example` sans vraie valeur.
- [ ] Historique : `git log -p --all -S"SECRET_KEY" -S"PASSWORD" -S"BEGIN PRIVATE KEY"` ; outil `gitleaks`/`trufflehog` si disponible.
- [ ] `SECRET_KEY` et `JWT_SIGNING_KEY` distinctes, aléatoires (≥ 50/64 car.), en variables d’environnement ou gestionnaire de secrets ; le démarrage échoue si absentes/égales à l’exemple (SEC-21).
- [ ] Aucun secret dans Docker image (`docker history`), dans la CI en clair, dans les logs de build.
- [ ] Rotation documentée (changer `JWT_SIGNING_KEY` déconnecte tout le monde : procédure prévue).

## 3. Base de données et données
- [ ] Utilisateur PostgreSQL applicatif sans `SUPERUSER`/`CREATEDB` ; connexion TLS (`sslmode=require` ou `verify-full`) ; port non exposé publiquement.
- [ ] Sauvegardes chiffrées, **restauration testée**, accès restreint ; durée de conservation définie (D8).
- [ ] Contraintes présentes (`\d+ facturation_facture` : CHECK, UNIQUE, FK PROTECT) ; migrations appliquées == modèles.
- [ ] Téléphones/noms : jamais dans les logs ; export/anonymisation sur demande documentés (SEC-30).

## 4. Journalisation et supervision
- [ ] `LOGGING` : JSON, niveau WARNING en prod, pas de `print`, pas de `request.data`/`headers` complets journalisés ; `grep -RInE "logger\.(info|debug|warning)\(.*(request\.data|password|token|telephone)" apps`.
- [ ] Sentry/équivalent : `send_default_pii=False`, scrubbing des en-têtes `Authorization`, `Cookie`.
- [ ] `JournalAudit` écrit pour connexion ok/échec, création/annulation, changement de prix, accès refusé ; non modifiable (admin en lecture seule).
- [ ] Alertes : pics de 401/403/429, échecs de connexion en rafale, 5xx.

## 5. Administration Django
`is_staff`/`is_superuser` limités et nominatifs · 2FA ou accès VPN/IP restreinte recommandé · pas de compte partagé · URL non standard · factures/journal en lecture seule · actions de masse « supprimer » retirées pour les modèles protégés.

## 6. Dépendances et chaîne de livraison
```bash
pip-audit -r requirements/base.txt            # CVE connues : aucune critique/élevée tolérée
pip list --outdated                            # écarts de versions de sécurité
bandit -r apps config -ll
```
- [ ] Versions **épinglées** (`==`) dans les fichiers requirements (le skeleton fournit des bornes : à remplacer) ; fichier de verrouillage ou hash recommandé.
- [ ] Paquets nécessaires seulement ; pas de paquet abandonné ; sources officielles (PyPI) ; `pip install --require-hashes` en production si possible.
- [ ] Image Docker : base `python:3.12-slim` à jour, utilisateur **non root**, pas d’outils de build dans l’image finale, `.dockerignore` (exclut `.env`, `.git`).
- [ ] CI : ruff, pytest, bandit, pip-audit, `check --deploy`, `makemigrations --check` ; branches protégées ; revue obligatoire.
- [ ] Mises à jour de sécurité appliquées sous 7 jours (critique) / 30 jours (autres).

## 7. Reverse proxy / infrastructure
TLS ≥ 1.2, certificats valides et renouvelés ; HTTP→HTTPS ; limite de taille de corps (Nginx `client_max_body_size 1m`) ; timeouts ; `X-Forwarded-*` posés **uniquement** par le proxy et `SECURE_PROXY_SSL_HEADER` configuré en conséquence ; l’API et le front sur le **même site** (cookie `SameSite=Strict`) ; ports de la base/Redis non publics ; fichiers statiques de l’admin servis séparément.

## 8. Constats typiques et gravité
| Constat | Gravité |
|---|---|
| Secret/clé dans le dépôt ou l’historique | Critique |
| `DEBUG=True` en production | Critique |
| `CORS_ALLOW_ALL_ORIGINS=True` avec credentials | Critique |
| CVE critique/élevée non corrigée dans une dépendance utilisée | Élevée/Critique |
| `ALLOWED_HOSTS=["*"]`, cookies sans `Secure`, HSTS absent | Élevée |
| Admin sur `/admin/` ouvert à Internet sans 2FA | Moyenne/Élevée |
| Swagger/Browsable API en production | Moyenne |
| Dépendances non épinglées | Moyenne |
| Conteneur root | Moyenne |
