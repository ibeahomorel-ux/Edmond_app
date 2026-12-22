from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.exceptions import ErreurMetier
from apps.core.mixins import EspaceScopedViewSetMixin
from apps.core.pagination import PaginationProduits
from apps.core.permissions import EstAdministrateur
from .models import Produit
from .serializers import (
    CategorieChambreEcritureSerializer,
    CategorieChambreLectureSerializer,
    CategorieProduitEcritureSerializer,
    CategorieProduitLectureSerializer,
    ChambreEcritureSerializer,
    ChambreLectureSerializer,
    ProduitAdminEcritureSerializer,
    ProduitAdminLectureSerializer,
    ProduitCatalogueSerializer,
)
from .services import (
    creer_categorie_chambre,
    creer_categorie_produit,
    creer_chambre,
    creer_produit_admin,
    lister_categories_chambres,
    lister_categories_produits,
    lister_chambres,
    lister_produits_admin,
    modifier_categorie_chambre,
    modifier_categorie_produit,
    modifier_chambre,
    modifier_produit_admin,
    supprimer_categorie_chambre,
    supprimer_categorie_produit,
)


@extend_schema_view(
    retrieve=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class ProduitCatalogueViewSet(EspaceScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    """Catalogue des produits ou chambres actifs d'un espace autorisé (6 éléments/page)."""

    serializer_class = ProduitCatalogueSerializer
    pagination_class = PaginationProduits

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Produit.objects.none()
        qs = Produit.objects.filter(espace=self.espace, actif=True).select_related("categorie")
        categorie = (self.request.query_params.get("categorie") or "").strip()
        if categorie:
            qs = qs.filter(categorie__nom=categorie)
        q = (self.request.query_params.get("q") or "").strip()
        if len(q) > 80:
            raise ErreurMetier("Requête invalide.")
        if q:
            qs = qs.filter(nom__icontains=q)
        return qs


@extend_schema_view(
    partial_update=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
    destroy=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class CategorieChambreAdminViewSet(viewsets.ViewSet):
    """CRUD des catégories de chambres (le prix par nuit est défini ici)."""

    permission_classes = [IsAuthenticated, EstAdministrateur]

    @extend_schema(responses={200: CategorieChambreLectureSerializer(many=True)})
    def list(self, request):
        return Response(lister_categories_chambres())

    @extend_schema(
        request=CategorieChambreEcritureSerializer,
        responses={201: CategorieChambreLectureSerializer},
    )
    def create(self, request):
        serializer = CategorieChambreEcritureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(creer_categorie_chambre(serializer.validated_data), status=status.HTTP_201_CREATED)

    @extend_schema(
        request=CategorieChambreEcritureSerializer,
        responses={200: CategorieChambreLectureSerializer},
    )
    def partial_update(self, request, pk=None):
        serializer = CategorieChambreEcritureSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(modifier_categorie_chambre(pk, serializer.validated_data, request.user, request))

    @extend_schema(responses={204: None})
    def destroy(self, request, pk=None):
        supprimer_categorie_chambre(pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema_view(
    partial_update=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class ChambreAdminViewSet(viewsets.ViewSet):
    """Gestion des chambres (aucune suppression ; le prix hérite toujours de la catégorie)."""

    permission_classes = [IsAuthenticated, EstAdministrateur]

    @extend_schema(responses={200: ChambreLectureSerializer(many=True)})
    def list(self, request):
        return Response(lister_chambres())

    @extend_schema(
        request=ChambreEcritureSerializer,
        responses={201: ChambreLectureSerializer},
    )
    def create(self, request):
        serializer = ChambreEcritureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(creer_chambre(serializer.validated_data), status=status.HTTP_201_CREATED)

    @extend_schema(
        request=ChambreEcritureSerializer,
        responses={200: ChambreLectureSerializer},
    )
    def partial_update(self, request, pk=None):
        serializer = ChambreEcritureSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(modifier_chambre(pk, serializer.validated_data))


@extend_schema_view(
    partial_update=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
    destroy=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class CategorieProduitAdminViewSet(viewsets.ViewSet):
    """CRUD des catégories de produits (synchronisées entre les espaces de type produits)."""

    permission_classes = [IsAuthenticated, EstAdministrateur]

    @extend_schema(responses={200: CategorieProduitLectureSerializer(many=True)})
    def list(self, request):
        return Response(lister_categories_produits())

    @extend_schema(
        request=CategorieProduitEcritureSerializer,
        responses={201: CategorieProduitLectureSerializer},
    )
    def create(self, request):
        serializer = CategorieProduitEcritureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(creer_categorie_produit(serializer.validated_data), status=status.HTTP_201_CREATED)

    @extend_schema(
        request=CategorieProduitEcritureSerializer,
        responses={200: CategorieProduitLectureSerializer},
    )
    def partial_update(self, request, pk=None):
        serializer = CategorieProduitEcritureSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(modifier_categorie_produit(pk, serializer.validated_data))

    @extend_schema(responses={204: None})
    def destroy(self, request, pk=None):
        supprimer_categorie_produit(pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


@extend_schema_view(
    partial_update=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class ProduitAdminViewSet(viewsets.ViewSet):
    """Gestion des produits multi-espaces (retrait/remise en vente sans suppression)."""

    permission_classes = [IsAuthenticated, EstAdministrateur]

    @extend_schema(responses={200: ProduitAdminLectureSerializer(many=True)})
    def list(self, request):
        return Response(lister_produits_admin())

    @extend_schema(
        request=ProduitAdminEcritureSerializer,
        responses={201: ProduitAdminLectureSerializer},
    )
    def create(self, request):
        serializer = ProduitAdminEcritureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(creer_produit_admin(serializer.validated_data), status=status.HTTP_201_CREATED)

    @extend_schema(
        request=ProduitAdminEcritureSerializer,
        responses={200: ProduitAdminLectureSerializer},
    )
    def partial_update(self, request, pk=None):
        serializer = ProduitAdminEcritureSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(modifier_produit_admin(pk, serializer.validated_data, request.user, request))
