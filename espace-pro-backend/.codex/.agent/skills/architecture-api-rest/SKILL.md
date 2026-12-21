---
name: architecture-api-rest
description: Architecture des API REST Django/DRF du projet Espace Pro — découpage vues/services/selectors, serializers, routes, pagination, format d’erreurs, ressources imbriquées par espace. À utiliser pour créer ou modifier toute route de l’API.
---

# Architecture des API REST (Django REST Framework)

## 1. Principe : vue mince → service (écriture) / selector (lecture) → serializer
```
Requête → URL → Vue (auth + permissions + validation) → service (règles métier, transaction) → modèle
                                                    └→ selector (lecture optimisée)           → serializer (JSON du contrat)
```
- **Vue** : 10–25 lignes. Elle ne contient ni règle métier ni requête complexe.
- **Service** (`services.py`) : fonctions `creer_facture(...)`, `annuler_facture(...)`. Elles ouvrent `transaction.atomic()`, lèvent des exceptions métier (`ErreurMetier(message, statut)`), appellent `journaliser(...)`.
- **Selector** (`selectors.py`) : `factures_de_l_espace(espace, utilisateur, filtres)` renvoie un queryset avec `select_related/prefetch_related`/`annotate`.
- **Serializer** : valide la **forme** (types, longueurs) et produit exactement les clés du contrat.

## 2. Exception métier et gestionnaire d’erreurs (`apps/core/exceptions.py`)
```python
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status as http


class ErreurMetier(Exception):
    """Règle métier non respectée. `message` est affiché tel quel à l’utilisateur (français)."""
    def __init__(self, message, statut=http.HTTP_400_BAD_REQUEST):
        super().__init__(message)
        self.message, self.statut = message, statut


def gestionnaire_erreurs(exc, contexte):
    if isinstance(exc, ErreurMetier):
        return Response({"erreur": exc.message}, status=exc.statut)
    reponse = exception_handler(exc, contexte)
    if reponse is None:                       # erreur inattendue : message générique, détail dans les logs seulement
        return Response({"erreur": "Erreur du serveur. Réessayez dans un instant."}, status=500)
    donnees = reponse.data
    if isinstance(donnees, dict) and "detail" in donnees:
        message = str(donnees["detail"])
    else:                                     # erreurs de validation de serializer : premier message lisible
        premier = next(iter(_messages(donnees)), "Requête invalide.")
        message = premier
    return Response({"erreur": message}, status=reponse.status_code)


def _messages(valeur):
    if isinstance(valeur, dict):
        for v in valeur.values():
            yield from _messages(v)
    elif isinstance(valeur, (list, tuple)):
        for v in valeur:
            yield from _messages(v)
    else:
        yield str(valeur)
```
Toutes les réponses d’erreur ont la forme `{ "erreur": "…" }` (c’est ce que lit le front).

## 3. Pagination du contrat (`apps/core/pagination.py`)
```python
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class PaginationEspacePro(PageNumberPagination):
    page_size_query_param = "taille"
    max_page_size = 50
    page_size = 10

    def get_paginated_response(self, donnees):
        return Response({"count": self.page.paginator.count, "page": self.page.number,
                         "pages": self.page.paginator.num_pages, "results": donnees})
```
Une page demandée hors limites doit renvoyer la dernière page (surcharger `paginate_queryset`) : le front corrige son numéro de page avec la valeur renvoyée.
Pour les produits : sous-classe avec `page_size = 6`.

## 4. Ressources imbriquées par espace (`apps/core/mixins.py`)
```python
from django.http import Http404
from apps.comptes.models import AccesEspace


class EspaceScopedMixin:
    """Toute vue sous /espaces/<slug>/… : l’espace n’existe que si l’utilisateur y a accès (sinon 404)."""
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)        # authentification d’abord
        try:
            self.acces = (AccesEspace.objects.select_related("espace")
                          .get(utilisateur=request.user, actif=True, espace__actif=True, espace__slug=kwargs["slug"]))
        except AccesEspace.DoesNotExist:
            raise Http404
        self.espace, self.role = self.acces.espace, self.acces.role
```

## 5. Exemple complet : liste des factures
```python
# apps/facturation/views.py
from rest_framework import generics
from apps.core.mixins import EspaceScopedMixin
from . import selectors
from .serializers import FactureListeSerializer


class FactureListeCreerView(EspaceScopedMixin, generics.GenericAPIView):
    serializer_class = FactureListeSerializer

    def get(self, request, slug):
        qs = selectors.factures_visibles(self.espace, request.user, self.role, request.query_params)
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(FactureListeSerializer(page, many=True).data)
```

## 6. Conventions de routes et codes HTTP
| Cas | Code |
|---|---|
| Lecture réussie | 200 |
| Création réussie | 201 (200 si rejeu idempotent) |
| Suppression/déconnexion sans contenu | 204 |
| Données invalides / règle métier | 400 |
| Non authentifié / jeton expiré | 401 |
| Rôle insuffisant (l’objet existe pour lui) | 403 |
| Objet ou espace inaccessible / inexistant | 404 |
| Conflit d’état (déjà annulée) | 409 |
| Trop de requêtes | 429 |

- URL en minuscules, mots français séparés par `-`, slash final obligatoire (`/tableau-de-bord/`).
- Verbes HTTP : GET lecture, POST création/action (`/annuler/` est une action, donc POST), pas de PUT/PATCH/DELETE exposés au MVP.
- Aucune route ne renvoie un objet « brut » du modèle : toujours un serializer dédié à l’usage (liste ≠ détail).

## 7. Serializers : règles
- `fields` explicites ; champs calculés `read_only` ; `StrictSerializerMixin` refuse les clés inconnues :
```python
class StrictSerializerMixin:
    def to_internal_value(self, data):
        inconnues = set(data) - set(self.fields)
        if inconnues:
            raise serializers.ValidationError("Champs non autorisés : " + ", ".join(sorted(inconnues)))
        return super().to_internal_value(data)
```
- Serializer de **sortie** distinct du serializer d’**entrée** pour la création (`FactureCreationSerializer` vs `FactureDetailSerializer`).
- Dates : `DateTimeField` avec fuseau local, nommée `date_iso` dans le JSON (`source="emise_le"`).
- Clés du contrat : `lignes[].nom/quantite/prix`, `client{nom,telephone}`, `serveur`, `statut`, `annulation{raison,date_iso}|null`, `total`.

## 8. Performance (obligatoire)
- `select_related("emise_par", "annulee_par")`, `prefetch_related("lignes")` sur le détail ; **la liste ne charge pas les lignes**.
- Test `django_assert_max_num_queries` sur chaque route de liste.
- Index alignés sur les filtres (voir `02-MODELES.md`).

## 9. Documentation
`drf-spectacular` : `@extend_schema` sur chaque vue (paramètres `q`, `date`, `page`, `taille`, exemples). `/api/schema/` accessible seulement en développement ou aux administrateurs.

## Checklist avant de rendre une route
- [ ] Clés/types/codes identiques au contrat
- [ ] Authentifiée + portée d’espace + rôle
- [ ] Serializer d’entrée strict, bornes de taille
- [ ] Erreurs en `{erreur}` et en français
- [ ] Pas de N+1, pagination plafonnée
- [ ] Tests (nominal, 400, 401, 403, 404, autre espace) + OpenAPI à jour
