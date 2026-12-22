from datetime import timedelta

from django.utils import timezone
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.exceptions import ErreurMetier
from apps.core.mixins import EspaceScopedViewSetMixin
from apps.core.pagination import PaginationEspacePro
from apps.core.permissions import AccesEspacePermission, EstAutoriseAnnulation
from apps.core.throttles import ThrottleCreationFacture
from .models import Facture
from .serializers import (
    AnnulationSerializer,
    FactureDetailSerializer,
    FactureEntreeSerializer,
    FactureListeSerializer,
)
from .services import annuler_facture, creer_facture


def _detail(facture):
    return Facture.objects.select_related("emise_par").prefetch_related("lignes").get(pk=facture.pk)


@extend_schema_view(
    retrieve=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
    annuler=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class FactureViewSet(EspaceScopedViewSetMixin, viewsets.GenericViewSet):
    """Gestion des factures d'un espace autorisé (sans suppression ; annulation tracée)."""

    pagination_class = PaginationEspacePro
    serializer_class = FactureDetailSerializer

    def get_throttles(self):
        if self.action == "create":
            return [ThrottleCreationFacture()]
        return super().get_throttles()

    def get_permissions(self):
        if self.action == "annuler":
            return [IsAuthenticated(), AccesEspacePermission(), EstAutoriseAnnulation()]
        return super().get_permissions()

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Facture.objects.none()
        return Facture.objects.filter(espace=self.espace).select_related("emise_par")

    @extend_schema(
        responses={200: FactureListeSerializer(many=True)},
        description="Liste paginée des factures de l’espace autorisé.",
    )
    def list(self, request, slug=None):
        qs = self.get_queryset()
        q = (request.query_params.get("q") or "").lstrip("#").strip()
        if len(q) > 40:
            raise ErreurMetier("Requête invalide.")
        if q:
            qs = qs.filter(numero__icontains=q)
        date_filter = request.query_params.get("date", "all")
        start = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        if date_filter == "today":
            qs = qs.filter(emise_le__gte=start)
        elif date_filter == "yesterday":
            qs = qs.filter(emise_le__gte=start - timedelta(days=1), emise_le__lt=start)
        elif date_filter != "all":
            raise ErreurMetier("Requête invalide.")
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(FactureListeSerializer(page, many=True).data)

    @extend_schema(responses={200: FactureDetailSerializer})
    def retrieve(self, request, pk=None, slug=None):
        facture = self.get_queryset().prefetch_related("lignes").filter(pk=pk).first()
        if not facture:
            raise ErreurMetier("Ressource introuvable.", 404)
        return Response(FactureDetailSerializer(facture).data)

    @extend_schema(
        request=FactureEntreeSerializer,
        responses={201: FactureDetailSerializer},
        examples=[
            OpenApiExample(
                "Vente terrasse",
                value={"client": {"nom": "Client passage", "telephone": ""}, "lignes": [{"produit": 1, "quantite": 2}]},
                request_only=True,
            )
        ],
    )
    def create(self, request, slug=None):
        serializer = FactureEntreeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        facture, creee = creer_facture(
            utilisateur=request.user,
            espace=self.espace,
            donnees=serializer.validated_data,
            cle_idempotence=request.headers.get("Idempotency-Key"),
        )
        return Response(
            FactureDetailSerializer(_detail(facture)).data,
            status=status.HTTP_201_CREATED if creee else status.HTTP_200_OK,
        )

    @extend_schema(
        request=AnnulationSerializer,
        responses={200: FactureDetailSerializer},
        examples=[
            OpenApiExample("Annulation motivée", value={"raison": "Erreur de saisie"}, request_only=True)
        ],
    )
    @action(detail=True, methods=["post"], url_path="annuler")
    def annuler(self, request, pk=None, slug=None):
        serializer = AnnulationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        facture = annuler_facture(
            utilisateur=request.user,
            espace=self.espace,
            facture_id=pk,
            raison=serializer.validated_data["raison"],
        )
        return Response(FactureDetailSerializer(_detail(facture)).data)
