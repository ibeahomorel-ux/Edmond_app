---
name: tests-backend
description: Écriture et organisation des tests du backend Espace Pro (pytest, pytest-django, factory_boy, API client) — authentification, matrice des rôles, IDOR, concurrence, idempotence, contrat JSON. À utiliser pour écrire, corriger ou évaluer des tests.
---

# Tests du backend

## 1. Outils et structure
`pytest`, `pytest-django`, `factory_boy`, `pytest-cov`, `freezegun` (dates). Config dans `pyproject.toml` : `DJANGO_SETTINGS_MODULE = config.settings.test`, `--reuse-db`, `-q`.
```
apps/<app>/tests/{test_models,test_services,test_api,test_permissions}.py     tests/contrat/   tests/securite/
```
Seuil : couverture ≥ 90 % sur `services`, `selectors`, `permissions`, `serializers` (`--cov-fail-under=90`).

## 2. Fixtures de base (`conftest.py`)
```python
import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken


@pytest.fixture
def client_api():
    return APIClient()

@pytest.fixture
def espace_terrasse(db): return EspaceFactory(slug="terrasse", type="produits")
@pytest.fixture
def espace_reception(db): return EspaceFactory(slug="reception", type="chambres")

def connecte(utilisateur):
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(utilisateur).access_token}",
                  HTTP_X_REQUESTED_WITH="XMLHttpRequest")
    return c

@pytest.fixture
def caissier_terrasse(espace_terrasse):
    u = UtilisateurFactory(); AccesEspaceFactory(utilisateur=u, espace=espace_terrasse, role="caissier"); return u
@pytest.fixture
def gerant_terrasse(espace_terrasse):
    u = UtilisateurFactory(); AccesEspaceFactory(utilisateur=u, espace=espace_terrasse, role="gerant"); return u
```

## 3. Matrice obligatoire des droits (paramétrée)
```python
import pytest

CAS = [  # (méthode, chemin, rôle, statut attendu)
    ("post", "/api/espaces/terrasse/factures/{id}/annuler/", "caissier", 403),
    ("post", "/api/espaces/terrasse/factures/{id}/annuler/", "gerant", 200),
    ("get",  "/api/espaces/terrasse/tableau-de-bord/", "caissier", 403),
    ("get",  "/api/espaces/terrasse/tableau-de-bord/", "gerant", 200),
    ("get",  "/api/espaces/reception/factures/", "gerant", 404),      # espace non accordé → 404
]

@pytest.mark.parametrize("methode,chemin,role,attendu", CAS)
def test_matrice_droits(methode, chemin, role, attendu, client_par_role, facture):
    reponse = getattr(client_par_role(role), methode)(chemin.format(id=facture.id))
    assert reponse.status_code == attendu
```
Chaque route : sans jeton → 401 ; jeton falsifié → 401 ; autre espace → 404.

## 4. Tests de contrat JSON
```python
def test_detail_facture_respecte_le_contrat(client_gerant, facture):
    r = client_gerant.get(f"/api/espaces/terrasse/factures/{facture.id}/")
    assert r.status_code == 200
    assert set(r.json()) == {"id", "numero", "date_iso", "statut", "client", "serveur",
                             "lignes", "total", "annulation"}
    assert set(r.json()["client"]) == {"nom", "telephone"}
    assert set(r.json()["lignes"][0]) == {"nom", "quantite", "prix"}
    assert r.json()["date_iso"].endswith("+01:00")
```
Pour chaque route : clés exactes (ni plus ni moins), types (`int` pour les montants), codes d’erreur, format `{erreur}`.

## 5. Tests d’intégrité et de concurrence
```python
@pytest.mark.django_db(transaction=True)
def test_numeros_uniques_en_concurrence(utilisateur, espace, produit):
    from concurrent.futures import ThreadPoolExecutor
    def creer(_):
        return services.creer_facture(utilisateur=utilisateur, espace=espace, donnees={"lignes": [{"produit": produit.id, "quantite": 1}]}).numero
    with ThreadPoolExecutor(8) as ex:
        numeros = list(ex.map(creer, range(20)))
    assert len(set(numeros)) == 20                         # aucun doublon
    nums = sorted(int(n[-4:]) for n in numeros); assert nums == list(range(nums[0], nums[0] + 20))   # aucun trou

def test_cle_idempotence_rejoue_la_meme_facture(client_gerant, produit):
    corps = {"lignes": [{"produit": produit.id, "quantite": 1}]}
    cle = {"HTTP_IDEMPOTENCY_KEY": "b1f6c8de-0c1a-4f6e-9d57-3a2f6d9a1a11"}
    r1 = client_gerant.post("/api/espaces/terrasse/factures/", corps, format="json", **cle)
    r2 = client_gerant.post("/api/espaces/terrasse/factures/", corps, format="json", **cle)
    assert (r1.status_code, r2.status_code) == (201, 200) and r1.json()["id"] == r2.json()["id"]
def test_prix_et_total_du_client_sont_ignores(): ...        # POST avec "total": 1 → 400 (champ inconnu)
def test_quantite_limites(): ...                            # 0, 100, -1, "a", 1.5 → 400 ; 1 et 99 → 201
def test_facture_annulee_exclue_du_tableau_de_bord(): ...
def test_facture_non_modifiable_ni_supprimable(): ...
def test_annulation_deux_fois_donne_409(): ...
```
Les tests de concurrence tournent sur **PostgreSQL** (service CI), pas sur SQLite.

## 6. Tests de sécurité (`tests/securite/`)
Entrées hostiles (`<script>alert(1)</script>`, `' OR 1=1 --`, 10 000 caractères, `\u0000`) → jamais de 500, jamais reflétées en HTML ; aucun champ sensible dans les réponses (`password`, `adresse_ip`, `emise_par` complet) ;
en-têtes de sécurité présents (HSTS, nosniff, X-Frame-Options) avec `prod.py` ; `DEBUG` faux ; throttling (429) ; aucune donnée personnelle dans les logs (`caplog`).

## 7. Performance
```python
def test_liste_factures_requetes(client_gerant, django_assert_max_num_queries):
    FactureFactory.create_batch(30, espace=espace)
    with django_assert_max_num_queries(6):
        client_gerant.get("/api/espaces/terrasse/factures/?taille=10")
```

## 8. Bonnes pratiques
- Un test = un comportement, nom en français explicite (`test_caissier_ne_peut_pas_annuler`).
- Données via factories (jamais de données réelles) ; mots de passe de test non réutilisables.
- Pas de `sleep` ; dates figées avec `freezegun`.
- Un bug corrigé = un test de non-régression écrit d’abord.
- Les tests ne dépendent pas de l’ordre d’exécution.
