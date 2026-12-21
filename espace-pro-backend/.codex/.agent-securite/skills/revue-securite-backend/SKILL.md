---
name: revue-securite-backend
description: Méthode complète de revue de sécurité d’un backend Django REST (Espace Pro) — cartographie des routes, OWASP API Security Top 10, injection, exposition de données, intégrité des factures, logs, rapport priorisé. À utiliser pour un audit global d’un lot ou avant mise en production.
---

# Revue de sécurité du backend (Django REST Framework)

## 1. Cartographie (30 min)
- Lister **toutes** les routes : `config/urls.py` + `urls.py` de chaque app. Pour chacune : méthode, auth, permissions, rôle, portée d’espace, throttling, serializer d’entrée/sortie.
- Tableau de travail :
| Route | Méthode | Auth | Rôle requis | Portée espace | Throttle | Entrées | Données sensibles en sortie |
- Repérer les routes **publiques** : seules `GET /etablissement/`, `GET /espaces/`, `POST /auth/connexion/`, `POST /auth/rafraichir/` sont permises (SEC-10). Toute autre `AllowAny` est un constat.
- Actifs sensibles : mots de passe (hash), jetons, téléphones/noms de clients, factures (intégrité), journal d’audit, clés de signature.

## 2. Passe automatisée
```bash
bandit -r apps config -ll -f txt
pip-audit -r requirements/base.txt
python manage.py check --deploy --settings=config.settings.prod
grep -RInE "AllowAny|csrf_exempt|__all__|\.raw\(|\.extra\(|cursor\(\)|eval\(|exec\(|pickle|yaml\.load\(|subprocess|os\.system|mark_safe|DEBUG *= *True|SECRET_KEY *=|verify=False" apps config
git log -p --all -S"SECRET" -- . | head      # secrets dans l’historique
```
Chaque résultat est **qualifié** (vrai positif ? atteignable ? par qui ?) — ne pas recopier la sortie brute des outils.

## 3. Revue manuelle par risque (OWASP API Top 10 – 2023)
**API1 BOLA/IDOR** — Pour chaque route avec identifiant : le queryset est-il filtré par l’espace **de l’utilisateur** ? Tester avec 2 espaces et 3 rôles (voir `audit-autorisations-idor`). 404 hors portée.
**API2 Authentification** — voir `audit-authentification-jwt`.
**API3 Propriétés d’objet** — Serializers : `fields` explicites ? champs en lecture seule (total, numero, statut, emise_par) bien ignorés/refusés à l’écriture ? Réponses sans données superflues (hash, IP, e-mail, identifiants d’autres employés) ?
**API4 Consommation de ressources** — Pagination plafonnée (≤ 50) ? Corps limité ? Throttling (connexion, création de facture) ? Requêtes lourdes (tableau de bord) protégées par cache/limites ? Longueurs max sur tous les textes ? Nombre de lignes de facture ≤ 50 ?
**API5 Autorisation de fonction** — Annulation et tableau de bord réservés au gérant/admin ? Aucune route d’écriture non prévue exposée (PUT/PATCH/DELETE sur factures/produits) ? Admin Django inaccessible aux non-`is_staff`, URL non standard ?
**API6 Flux métier sensibles** — Création de facture : idempotence ; impossibilité de forger prix/total/numéro/date ; annulation unique (409) ; journalisation. Tentative d’abus : créer 10 000 factures → throttling.
**API7 SSRF** — Aucune requête sortante initiée par l’utilisateur ? (doit rester vrai).
**API8 Mauvaise configuration** — voir `audit-configuration-et-dependances`.
**API9 Inventaire** — Routes de debug, schéma OpenAPI/Swagger accessibles en production ? Anciennes versions ? `show_urls` ne révèle aucune route orpheline.
**API10 Consommation d’API tierces** — aucune ; toute future intégration passe par revue.

## 4. Injection et traitement des entrées
- ORM partout ; `raw()/extra()/cursor` interdits sauf paramètres liés. Recherche `q` : `icontains` (pas de regex fournie par l’utilisateur).
- Tests d’entrées hostiles sur chaque champ texte et paramètre : `' OR '1'='1`, `"; DROP TABLE`, `<script>`, `{{7*7}}`, `${jndi:…}`, `../../etc/passwd`, `\u0000`, emoji, 100 000 caractères, nombres négatifs/énormes (`2**63`), types inattendus (liste à la place d’un entier, `null`).
- Attendu : 400 propre, jamais 500, aucune réflexion non échappée, aucune requête SQL anormale.
- JSON : refuser les clés inconnues ; `JSONParser` seul (pas de `FormParser`/`MultiPartParser` inutiles).
- En-têtes : `Content-Type` imposé, `X-Forwarded-For` non de confiance sauf proxy déclaré.

## 5. Exposition de données
- Les messages d’erreur ne contiennent ni trace, ni requête SQL, ni chemin de fichier, ni existence d’un compte.
- Logs : pas de mot de passe, jeton, cookie, corps de connexion, téléphone complet (SEC-28). Vérifier `LOGGING`, les `print`, `logger.info(request.data)`.
- Données personnelles : minimiser, masquer en logs, conservation définie (SEC-30).
- Sauvegardes et exports : chiffrés, accès restreint.

## 6. Intégrité des factures (spécifique au métier)
- Aucune voie pour modifier/supprimer une facture ou une ligne (API, admin, shell de gestion, `QuerySet.update()`/`bulk_update`/`delete()` ailleurs dans le code ?). Rechercher `Facture.objects.filter(...).update(` et `.delete(`.
- Numérotation sous verrou ; contraintes de base présentes ; journal d’audit append-only (`has_change_permission=False`, pas de `delete` en admin).
- Le total en base = somme des lignes (test de cohérence / commande de contrôle `verifier_integrite_factures`).

## 7. Rapport et suivi
Classer, prouver, corriger, revérifier (voir `AGENT.md`). Pour chaque correctif demander un **test de non-régression** dans `tests/securite/`.
Ajouter au rapport la liste « **Vérifié et conforme** » (SEC-xx contrôlés) : elle sert de preuve d’audit.

## 8. Liste rapide « les 15 erreurs les plus fréquentes »
1. `Model.objects.get(pk=…)` sans filtre d’espace · 2. `fields="__all__"` · 3. permission oubliée (route publique par défaut) · 4. total/prix du client accepté ·
5. refresh JWT dans localStorage/JSON · 6. pas de liste noire/rotation · 7. message de connexion qui distingue « inconnu » / « mauvais mot de passe » · 8. pas de verrouillage ·
9. `CORS_ALLOW_ALL_ORIGINS=True` · 10. `DEBUG=True` ou `ALLOWED_HOSTS=["*"]` · 11. secrets dans le dépôt · 12. logs avec données personnelles ·
13. Swagger/Browsable API en production · 14. pagination sans plafond · 15. dépendances non épinglées/non auditées.
