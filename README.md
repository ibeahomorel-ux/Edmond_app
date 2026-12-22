# Espace Pro – Frontend React & Backend Django

Application de caisse, facturation, tableau de bord et administration (Hôtel Edmond).

- **Frontend** : React 19, Vite 6, `react-icons` (Lucide), CSS modulaire.
- **Backend** : Python / Django 5.2, Django REST Framework 3.16 (ViewSets & Routers), `drf-spectacular` (OpenAPI 3 / Swagger UI), `django-axes`, `argon2-cffi`, `django-cors-headers`.
- **Authentification** : Sessions Django uniques + cookies sécurisés (`HttpOnly`, `SameSite=Strict`, `Secure` en production) + protection CSRF (`X-CSRFToken`). Le système JWT précédent a été retiré de l'exécution pour éviter deux mécanismes concurrents.

## Démarrer en développement

### 1. Backend Django
```bash
cd backend
cp .env.example .env
python manage.py migrate
python manage.py charger_donnees_demo   # DEBUG=True uniquement
python manage.py runserver 127.0.0.1:8000
```
Documentation interactive Swagger UI (DEBUG uniquement) :
- `http://127.0.0.1:8000/api/docs/`
- Schéma OpenAPI : `http://127.0.0.1:8000/api/schema/`

### 2. Frontend React
```bash
cd frontend
cp .env.example .env.local   # VITE_API_MODE=http (ou demo)
npm install
npm run dev                  # http://localhost:5173
npm run build                # build de production dans dist/
```
En développement, Vite proxifie `/api` vers `http://127.0.0.1:8000` (same-origin, cookies de session et CSRF transmis nativement).

## Module Administration (`/admin`)

Accessible via `/admin` (ou `#/admin` sur hébergement statique) avec 4 onglets :
1. **Utilisateurs** : création, modification, réinitialisation du mot de passe (≥ 10 car.), rôles (`caissier`, `gerant`, `admin`), accès aux espaces, droit `peut_annuler_factures`, activation/désactivation (révoque immédiatement les sessions).
2. **Connectés** : suivi en temps réel (actualisé toutes les 20 s) des sessions actives (rôle, espace, début, dernière activité) et révocation immédiate.
3. **Chambres** : catégories de chambres (prix par nuit propagé automatiquement aux chambres, sans modifier les factures émises) et gestion des chambres.
4. **Produits** : catégories de produits et produits multi-espaces (retrait/remise en vente sans suppression).

## Données de démonstration

Voir [DEMO.md](DEMO.md) pour la liste des espaces, chambres, produits, comptes de démonstration et la procédure sécurisée (`python manage.py seed_demo_data`, local et staging cloud).

## Maintenance & production

Voir [API.md](API.md) pour la documentation complète des endpoints, serializers, ViewSets, permissions, variables d'environnement et la checklist de mise en production (Redis, Gunicorn, `collectstatic`, `clearsessions`, `purger_idempotence`).

## Tests

```bash
cd backend
pytest -v
python manage.py spectacular --validate --fail-on-warn
python manage.py purger_idempotence --heures 48

cd ../frontend
npm run build
```
