# 05 — Exigences de sécurité du backend

Chaque exigence est numérotée (`SEC-xx`) pour que l’agent QA et l’agent sécurité puissent y faire référence.

## A. Authentification (JWT)
- **SEC-01** `djangorestframework-simplejwt` : `ACCESS_TOKEN_LIFETIME = 10 min`, `REFRESH_TOKEN_LIFETIME = 8 h`, `ROTATE_REFRESH_TOKENS = True`, `BLACKLIST_AFTER_ROTATION = True` (+ app `rest_framework_simplejwt.token_blacklist`), `ALGORITHM = "HS256"` avec clé dédiée `JWT_SIGNING_KEY` **différente** de `SECRET_KEY` (≥ 64 octets aléatoires) ou `RS256` si déploiement multi-services. `UPDATE_LAST_LOGIN = True`.
- **SEC-02** Le refresh token n’est **jamais** renvoyé dans le corps JSON : cookie `refresh`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth/`, `Max-Age` = durée du refresh.
- **SEC-03** Routes à cookie (`rafraichir`, `deconnexion`) : refuser (403) toute requête sans l’en-tête `X-Requested-With: XMLHttpRequest` ou dont l’origine n’est pas autorisée (protection CSRF). Vérifier `Origin` lorsqu'il est présent, avec la liste blanche `CSRF_TRUSTED_ORIGINS`/l’origine de l’hôte ; un site tiers ne peut pas poser cet en-tête sans préalable CORS accepté. Pas de `@csrf_exempt` sans cette garde.
- **SEC-04** Déconnexion : mettre le refresh sur liste noire **et** effacer le cookie. Un refresh réutilisé après rotation ⇒ révoquer toute la famille de jetons de l’utilisateur et journaliser (`acces_refuse`).
- **SEC-05** `django-axes` : 5 échecs → verrouillage 15 min par (identifiant, IP) ; `AXES_RESET_ON_SUCCESS = True`; réponse 429 en français.
- **SEC-06** Throttling DRF : anonyme 30/min, connexion 10/min/IP, utilisateur 300/min, création de facture 60/min/utilisateur.
- **SEC-07** Mots de passe : Argon2 en premier dans `PASSWORD_HASHERS`, longueur ≥ 10, validateurs Django actifs (commun, numérique, similarité). Aucune politique de rotation forcée sans besoin.
- **SEC-08** Message de connexion unique pour identifiant inconnu et mot de passe faux ; durée de réponse comparable (appeler le hasher même si l’utilisateur n’existe pas).
- **SEC-09** Compte désactivé (`is_active=False`) ou accès retiré ⇒ les jetons existants cessent de fonctionner à la requête suivante (vérification en base à chaque requête, `USER_AUTHENTICATION_RULE` par défaut).

## B. Autorisation (la faille n°1 des API : BOLA/IDOR)
- **SEC-10** `DEFAULT_PERMISSION_CLASSES = ["rest_framework.permissions.IsAuthenticated"]`. Les routes sans access token (`etablissement`, `espaces`, `connexion`, `rafraichir`, `deconnexion`) déclarent `permission_classes = [AllowAny]` explicitement, avec un commentaire. Seules les trois premières sont publiques ; `rafraichir` et `deconnexion` restent protégées par SEC-03 et le cookie refresh.
- **SEC-11** Toute vue sous `/espaces/{slug}/…` hérite de `EspaceScopedMixin` : résout l’espace **uniquement** via les `AccesEspace` actifs de `request.user` ; sinon `Http404`. Tous les querysets sont filtrés par cet espace. Aucune requête `Model.objects.get(pk=…)` sans filtre d’espace.
- **SEC-12** Permissions par rôle : classes `EstGerantOuAdmin` (annulation, tableau de bord) ; un test par route et par rôle (matrice complète) est obligatoire.
- **SEC-13** Mass assignment : les serializers déclarent `fields` **explicitement** (jamais `__all__`), les champs calculés sont `read_only`, et les champs inconnus envoyés par le client sont refusés (`StrictSerializerMixin`).
- **SEC-14** L’API est en **lecture seule** pour catalogue, espaces, établissement (pas de POST/PUT/PATCH/DELETE exposé). Le CRUD passe par l’admin Django (réservé aux `is_staff`).

## C. Validation et intégrité
- **SEC-15** Aucune confiance dans les montants, prix, totaux, numéros, dates, statuts, serveur envoyés par le client (voir `04-REGLES-METIER.md` §3).
- **SEC-16** Bornes : `quantite` 1..99, ≤ 50 lignes, textes à longueur maximale, `taille` de page ≤ 50, `page` ≥ 1, corps JSON ≤ 100 Ko (`DATA_UPLOAD_MAX_MEMORY_SIZE`).
- **SEC-17** Création/annulation dans `transaction.atomic()` + `select_for_update()` ; contraintes de base (CheckConstraint, Unique) en dernier rempart.
- **SEC-18** Idempotence de la création (`Idempotency-Key` UUID, unicité par utilisateur).
- **SEC-19** Échappement : les textes libres (raison, nom du client) sont stockés bruts mais jamais interprétés comme HTML ; le JSON est la seule sortie (renderer JSON uniquement en production, Browsable API désactivée).
- **SEC-20** ORM exclusivement ; si du SQL brut est indispensable : paramètres liés (`%s`), jamais de f-string.

## D. Configuration et déploiement
- **SEC-21** `DEBUG=False` en production ; `SECRET_KEY`, `JWT_SIGNING_KEY`, identifiants BD lus dans l’environnement ; `.env` non versionné ; l’application **refuse de démarrer** si une clé est absente ou égale à la valeur d’exemple.
- **SEC-22** `ALLOWED_HOSTS` explicite ; `SECURE_SSL_REDIRECT=True`, `SECURE_PROXY_SSL_HEADER` si proxy ; `SECURE_HSTS_SECONDS=31536000`, `INCLUDE_SUBDOMAINS`, `PRELOAD` après validation ; `SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE=True` (l’admin utilise la session) ; `SECURE_CONTENT_TYPE_NOSNIFF=True` ; `X_FRAME_OPTIONS="DENY"` ; `SECURE_REFERRER_POLICY="same-origin"`.
- **SEC-23** CORS : `CORS_ALLOWED_ORIGINS` = liste exacte (jamais `CORS_ALLOW_ALL_ORIGINS`), `CORS_ALLOW_CREDENTIALS=True`, en-têtes autorisés limités (`authorization`, `content-type`, `idempotency-key`, `x-requested-with`).
- **SEC-24** `python manage.py check --deploy` sans avertissement ; admin Django sur une URL non standard (`ADMIN_URL` en variable d’environnement) et restreinte par IP/VPN si possible.
- **SEC-25** Base : utilisateur applicatif aux droits minimaux (pas de superuser), connexion TLS, sauvegardes chiffrées testées (restauration).
- **SEC-26** Fichiers de dépendances **épinglés** (`==`), `pip-audit` et `bandit` dans la CI, mise à jour de sécurité sous 7 jours pour les CVE critiques.

## E. Journalisation et audit
- **SEC-27** `JournalAudit` pour : connexions (ok/échec), déconnexion, création/annulation de facture, modification de prix, accès refusé. Append-only (aucune route, admin en lecture seule).
- **SEC-28** Logs applicatifs JSON, niveau `WARNING` en production, identifiant de requête ; **jamais** : mot de passe, jeton, cookie, numéro de téléphone complet (masquer : `06 ••• •• 78`), corps de requête de connexion.
- **SEC-29** Erreurs 500 : message générique côté client, détail uniquement dans les logs/Sentry (sans données personnelles : `send_default_pii=False`).

## F. Données personnelles
- **SEC-30** Le téléphone et le nom du client sont des données personnelles : accès limité aux rôles autorisés, pas dans les logs, durée de conservation documentée (décision D8), export/suppression sur demande via procédure admin (les factures sont anonymisées — nom/téléphone effacés — mais conservées pour la comptabilité).

## G. Correspondance OWASP API Security Top 10 (2023)
| Risque | Exigences |
|---|---|
| API1 Broken Object Level Authorization | SEC-10, 11, 12 |
| API2 Broken Authentication | SEC-01 à 09 |
| API3 Broken Object Property Level Authorization | SEC-13, 15 |
| API4 Unrestricted Resource Consumption | SEC-05, 06, 16 |
| API5 Broken Function Level Authorization | SEC-12, 14 |
| API6 Unrestricted Access to Sensitive Business Flows | SEC-06, 17, 18 |
| API7 Server Side Request Forgery | Aucune requête sortante prévue ; interdite sans revue sécurité |
| API8 Security Misconfiguration | SEC-21 à 25 |
| API9 Improper Inventory Management | OpenAPI à jour (`drf-spectacular`), pas de routes de debug, versionnement |
| API10 Unsafe Consumption of APIs | Aucune API tierce dans le MVP ; toute intégration future passe par revue sécurité |
