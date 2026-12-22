# Documentation technique de l’API — Espace Pro v2.0

## 1. Architecture DRF (ViewSets & Routers)

Toutes les API sont implémentées avec des **DRF ViewSets** enregistrés via `SimpleRouter` et exposées sous le préfixe `/api/`.

| Application | ViewSet | Route(s) | Méthodes | Permissions |
|---|---|---|---|---|
| `etablissement` | `EtablissementViewSet` | `/api/etablissement/` | `GET` | `AllowAny` |
| `espaces` | `EspaceViewSet` | `/api/espaces/`, `/api/espaces/<slug>/` | `GET` | `AllowAny` |
| `comptes` | `AuthViewSet` | `/api/auth/csrf/`, `/api/auth/session/`, `/api/auth/connexion/`, `/api/auth/connexion-admin/`, `/api/auth/deconnexion/` | `GET` / `POST` | `AllowAny` (`IsAuthenticated` sur `session/`), CSRF exigé sur `POST`, `ThrottleConnexion` sur logins |
| `comptes` | `UtilisateurAdminViewSet` | `/api/admin-api/utilisateurs/`, `/api/admin-api/utilisateurs/<id>/` | `GET`, `POST`, `PATCH` | `IsAuthenticated`, `EstAdministrateur` |
| `comptes` | `SessionAdminViewSet` | `/api/admin-api/sessions/`, `/api/admin-api/sessions/<id>/revoquer/` | `GET`, `POST` | `IsAuthenticated`, `EstAdministrateur` |
| `catalogue` | `ProduitCatalogueViewSet` | `/api/espaces/<slug>/produits/`, `/api/espaces/<slug>/produits/<id>/` | `GET` | `IsAuthenticated`, `AccesEspacePermission` |
| `catalogue` | `CategorieChambreAdminViewSet` | `/api/admin-api/categories-chambres/`, `/api/admin-api/categories-chambres/<id>/` | `GET`, `POST`, `PATCH`, `DELETE` | `IsAuthenticated`, `EstAdministrateur` |
| `catalogue` | `ChambreAdminViewSet` | `/api/admin-api/chambres/`, `/api/admin-api/chambres/<id>/` | `GET`, `POST`, `PATCH` | `IsAuthenticated`, `EstAdministrateur` |
| `catalogue` | `CategorieProduitAdminViewSet` | `/api/admin-api/categories-produits/`, `/api/admin-api/categories-produits/<id>/` | `GET`, `POST`, `PATCH`, `DELETE` | `IsAuthenticated`, `EstAdministrateur` |
| `catalogue` | `ProduitAdminViewSet` | `/api/admin-api/produits/`, `/api/admin-api/produits/<id>/` | `GET`, `POST`, `PATCH` | `IsAuthenticated`, `EstAdministrateur` |
| `facturation` | `FactureViewSet` | `/api/espaces/<slug>/factures/`, `/api/espaces/<slug>/factures/<id>/`, `/api/espaces/<slug>/factures/<id>/annuler/` | `GET`, `POST` | `IsAuthenticated`, `AccesEspacePermission` (+ `EstAutoriseAnnulation` sur `annuler/`) |
| `tableau_bord` | `TableauBordViewSet` | `/api/espaces/<slug>/tableau-de-bord/`, `/api/espaces/<slug>/tableau-de-bord/evolution/` | `GET` | `IsAuthenticated`, `AccesEspacePermission`, `EstGerantOuAdmin` |

Swagger UI (en `DEBUG=True`) : `GET /api/docs/` · Schéma OpenAPI 3.0.3 : `GET /api/schema/`.

## 2. Authentification et sécurité

Le backend utilise **uniquement** les sessions Django (`rest_framework.authentication.SessionAuthentication`) :

- **Cookie de session** : `sessionid` en base (`django.contrib.sessions.backends.db`), `HttpOnly=True`, `SameSite=Strict`, `Secure=True` en production, durée 8 h (`SESSION_COOKIE_AGE=28800`), expiration à la fermeture du navigateur (`SESSION_EXPIRE_AT_BROWSER_CLOSE=True`).
- **Protection CSRF** : cookie `csrftoken` posé via `GET /api/auth/csrf/`, renvoyé dans l'en-tête `X-CSRFToken` par le frontend sur toutes les méthodes non sûres (`POST`, `PUT`, `PATCH`, `DELETE`), vérifié sur les routes authentifiées ET sur les connexions/déconnexions (`@csrf_protect`).
- **Anti brute-force** : `django-axes` (5 échecs / 15 min) + `ThrottleConnexion` (`10/min`).
- **Mots de passe** : `Argon2PasswordHasher` + validateurs Django (10 caractères minimum).
- **Anti mass assignment** : `StrictSerializerMixin` rejette tout champ JSON inconnu (HTTP `400`).
- **Révocation immédiate** : `SessionUtilisateur` suit chaque session active (`utilisateur`, `espace`, `role`, `debut`, `derniere_activite`, `adresse_ip`). Révoquer une session ou désactiver un compte / changer son mot de passe supprime immédiatement la session Django correspondante.
- **Protection dernier admin** : HTTP `409` si tentative d'auto-désactivation ou de suppression/rétrogradation du dernier administrateur actif.
- **JWT** : désactivé de l'exécution (`rest_framework_simplejwt.token_blacklist` reste uniquement dans `INSTALLED_APPS` pour ne pas provoquer de migration destructive sur les tables existantes).
- **Erreurs** : format uniforme `{ "erreur": "<message>" }`, sans fuite de traces serveur (`gestionnaire_erreurs`).
- **En-têtes / CORS** : `CORS_ALLOWED_ORIGINS` explicite, `CORS_ALLOW_CREDENTIALS=True`, `SECURE_HSTS_SECONDS=31536000`, `SECURE_SSL_REDIRECT=True`, `X_FRAME_OPTIONS="DENY"`, `SECURE_CONTENT_TYPE_NOSNIFF=True` en production.

## 3. Serializers principaux

- `apps.etablissement.serializers.EtablissementSerializer`
- `apps.espaces.serializers.EspaceSerializer`
- `apps.comptes.serializers` : `ConnexionSerializer`, `ConnexionAdminSerializer`, `UtilisateurAdminLectureSerializer`, `UtilisateurAdminEcritureSerializer`, `SessionAdminSerializer`, `UtilisateurResumeSerializer`
- `apps.catalogue.serializers` : `ProduitCatalogueSerializer`, `CategorieChambreLectureSerializer`, `CategorieChambreEcritureSerializer`, `ChambreLectureSerializer`, `ChambreEcritureSerializer`, `CategorieProduitLectureSerializer`, `CategorieProduitEcritureSerializer`, `ProduitAdminLectureSerializer`, `ProduitAdminEcritureSerializer`
- `apps.facturation.serializers` : `LigneEntreeSerializer`, `ClientEntreeSerializer`, `FactureEntreeSerializer`, `AnnulationSerializer`, `FactureListeSerializer`, `FactureDetailSerializer`

## 4. Règles métier & réutilisation des modèles

- **Rôles** : `caissier`, `gerant`, `admin` (par espace via `AccesEspace`). Le champ additif `AccesEspace.peut_annuler_factures` permet d'autoriser ponctuellement un caissier à annuler des factures (les gérants et admins restent automatiquement autorisés).
- **Chambres & produits** : réutilisation complète des tables existantes `catalogue.Categorie` et `catalogue.Produit` (aucune rupture avec `LigneFacture`, `facturation` ou `tableau_bord`).
  - `Categorie.prix_nuit` (nullable, additif) définit le prix des catégories de chambres et propage automatiquement le tarif aux chambres rattachées (sans jamais modifier les factures émises, avec audit `PRIX_MODIFIE`).
  - Les catégories de produits et produits multi-espaces sont synchronisés transactionnellement par nom sur les espaces de type `produits`. Retirer un produit d'un espace désactive sa ligne (`actif=False`) sans la supprimer.
- **Factures** : numérotation atomique `FAC-AAAA-NNNN`, idempotence (`Idempotency-Key`), prix recalculés côté serveur, immuabilité et suppression interdite.

## 5. Migrations effectuées (additives, sans perte de données)

1. `catalogue.0002_categorie_prix_nuit_and_more` : ajout de `Categorie.prix_nuit` + contrainte `categorie_prix_nuit_positif`.
2. `comptes.0002_accesespace_peut_annuler_factures_and_more` : ajout de `AccesEspace.peut_annuler_factures` + création de `SessionUtilisateur`.

## 6. Variables d'environnement

### Backend (`backend/.env`)
| Variable | Rôle | Défaut (dev) |
|---|---|---|
| `DJANGO_SETTINGS_MODULE` | `config.settings.dev` / `prod` | `config.settings.dev` |
| `SECRET_KEY` | Clé secrète Django (≥ 50 car. en prod) | `dev-only-change-me` |
| `DEBUG` | Mode debug (Swagger actif si `True`) | `False` |
| `ALLOWED_HOSTS` | Hôtes autorisés | `localhost,127.0.0.1` |
| `DATABASE_URL` | Connexion DB (`sqlite:///...` ou `postgres://...`) | `sqlite:///db.sqlite3` |
| `REDIS_URL` | Cache Redis (recommandé en production multi-workers, ex. `redis://127.0.0.1:6379/1`) | `""` (`LocMemCache`) |
| `CORS_ALLOWED_ORIGINS` | Origines CORS autorisées | `[]` (`localhost:5173` en dev) |
| `CSRF_TRUSTED_ORIGINS` | Origines CSRF de confiance | `[]` (`localhost:5173` en dev) |
| `ADMIN_URL` | URL de l'admin Django classique | `gestion-interne/` |
| `SESSION_COOKIE_AGE` | Durée de session en secondes | `28800` (8 h) |
| `SESSION_COOKIE_SAMESITE` | Politique SameSite du cookie de session | `Strict` |
| `CSRF_COOKIE_SAMESITE` | Politique SameSite du cookie CSRF | `Strict` |
| `DJANGO_LOG_LEVEL` / `APP_LOG_LEVEL` | Niveaux de logs console | `INFO` |

### Frontend (`frontend/.env.local`)
| Variable | Rôle |
|---|---|
| `VITE_API_MODE` | `http` (backend Django réel) ou `demo` (faux backend mémoire) |
| `VITE_API_URL` | Préfixe API (`/api` par défaut) |

## 7. Checklist de mise en production

1. Installer les dépendances de production : `pip install -r backend/requirements/prod.txt` (`gunicorn`, `psycopg`, `redis`).
2. Définir un `backend/.env` de production avec `DJANGO_SETTINGS_MODULE=config.settings.prod`, `DEBUG=False`, une `SECRET_KEY` aléatoire (≥ 50 car.), `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS` et `CSRF_TRUSTED_ORIGINS` en HTTPS strict, `DATABASE_URL=postgres://...`, `REDIS_URL=redis://...` et une `ADMIN_URL` personnalisée.
3. Lancer les vérifications : `python manage.py check --deploy`, `python manage.py migrate --noinput`, `python manage.py collectstatic --noinput`.
4. Servir le backend via Gunicorn (`gunicorn config.wsgi:application --bind 127.0.0.1:8000 --workers 3`) derrière un reverse proxy HTTPS (Nginx/Caddy) avec fallback SPA vers `frontend/dist/index.html` pour `/admin`.
5. Planifier les tâches quotidiennes (cron / systemd timer) :
   - `python manage.py clearsessions`
   - `python manage.py purger_idempotence --heures 48`
6. Configurer des sauvegardes automatisées chiffrées de la base PostgreSQL.

