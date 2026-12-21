# 06 — Architecture du projet backend

## 1. Arborescence cible
```
espace-pro-backend/
├── AGENTS.md                      règles communes lues par tous les agents
├── .codex/                        agents IA : développeur, QA, sécurité (+ leurs skills)
├── docs/                          spécifications (ce dossier)
├── manage.py
├── config/
│   ├── settings/{base,dev,prod,test}.py
│   ├── urls.py   asgi.py   wsgi.py
├── apps/
│   ├── core/            mixins de modèles, pagination, gestion d’erreurs, permissions communes, utilitaires
│   ├── comptes/         Utilisateur, AccesEspace, vues d’authentification JWT
│   ├── etablissement/   Etablissement + route GET /etablissement/
│   ├── espaces/         Espace + route GET /espaces/
│   ├── catalogue/       Categorie, Produit + route GET …/produits/
│   ├── facturation/     Facture, LigneFacture, SequenceFacture, CleIdempotence + routes factures
│   ├── tableau_bord/    services d’agrégation + routes tableau-de-bord (sans modèle)
│   └── audit/           JournalAudit + helper `journaliser()`
├── tests/                         tests transverses (sécurité, contrat d’API)
├── requirements/{base,dev,prod}.txt
├── .env.example   .gitignore   pyproject.toml (ruff, pytest)   Dockerfile   docker-compose.yml
```
Chaque application suit la même forme :
```
apps/<nom>/
├── models.py
├── admin.py
├── serializers.py       validation et représentation JSON (clés du contrat)
├── services.py          règles métier (fonctions pures + transactions), sans HTTP
├── selectors.py         requêtes de lecture optimisées (select_related, annotate)
├── permissions.py
├── views.py             minces : valident, appellent services/selectors, sérialisent
├── urls.py
├── migrations/
└── tests/{test_models,test_services,test_api,test_permissions}.py
```

## 2. Principes
1. **Vues minces, services épais** : aucune règle métier dans les vues ni dans les serializers (sauf validation de format). Les services sont testables sans HTTP.
2. **Lecture = selectors, écriture = services** (transaction atomique, journal d’audit).
3. **Un seul endroit pour la portée d’espace** : `apps/core/mixins.py::EspaceScopedMixin` (voir skill `securisation-api`).
4. **Format d’erreur unique** : `apps/core/exceptions.py::gestionnaire_erreurs` transforme toute exception DRF/Django en `{ "erreur": "message en français" }` avec le bon statut (voir le contrat).
5. **Pagination unique** : `apps/core/pagination.py::PaginationEspacePro` renvoie `{count, page, pages, results}`, `taille` par défaut selon la vue, plafond 50.
6. **Noms de champs JSON en français** et exactement ceux du contrat ; les noms de colonnes de la base peuvent différer (le serializer fait la traduction).
7. **Aucune logique dans `signals.py`** sauf l’audit ; préférer l’appel explicite.

## 3. Réglages (`config/settings`)
- `base.py` : apps, middleware (`SecurityMiddleware`, `CorsMiddleware` **avant** `CommonMiddleware`, `AxesMiddleware` en dernier), `REST_FRAMEWORK`, `SIMPLE_JWT`, i18n (`fr`, `Africa/Brazzaville`), `AUTH_USER_MODEL`, hashers Argon2, validateurs de mot de passe.
- `dev.py` : `DEBUG=True`, SQLite ou Postgres local, CORS vers `http://localhost:5173`, cookies non `Secure`, Browsable API autorisée.
- `prod.py` : tout le durcissement de `05-SECURITE.md` §D ; refuse de démarrer si une variable obligatoire manque.
- `test.py` : hashers rapides (MD5), cache mémoire, throttling désactivé (sauf tests dédiés).

Extrait attendu de `REST_FRAMEWORK` :
```python
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": ["rest_framework.parsers.JSONParser"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.PaginationEspacePro",
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "DEFAULT_THROTTLE_CLASSES": ["rest_framework.throttling.AnonRateThrottle", "rest_framework.throttling.UserRateThrottle"],
    "DEFAULT_THROTTLE_RATES": {"anon": "30/min", "user": "300/min", "connexion": "10/min", "creation_facture": "60/min"},
    "EXCEPTION_HANDLER": "apps.core.exceptions.gestionnaire_erreurs",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}
```

## 4. Routes (`config/urls.py`)
```python
urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/", include("apps.comptes.urls")),          # auth/connexion, auth/rafraichir, auth/deconnexion
    path("api/", include("apps.etablissement.urls")),    # etablissement/
    path("api/", include("apps.espaces.urls")),          # espaces/
    path("api/espaces/<slug:slug>/", include("apps.catalogue.urls")),
    path("api/espaces/<slug:slug>/", include("apps.facturation.urls")),
    path("api/espaces/<slug:slug>/", include("apps.tableau_bord.urls")),
]
```

## 5. Conventions de code
- Python typé là où cela aide (signatures de services), docstrings en français pour les règles métier, **commentaires qui expliquent le pourquoi**.
- `ruff` (règles E, F, I, B, S, DJ, UP), lignes ≤ 100 caractères. Imports triés. Pas de `print`.
- Commits atomiques « type(portée): message » en français (`feat(facturation): création idempotente`).
- Migrations : une par changement logique, jamais éditées après fusion, revues par l’agent QA (pas d’opération destructive sans plan).
- Aucune donnée réelle dans les fixtures de test.
