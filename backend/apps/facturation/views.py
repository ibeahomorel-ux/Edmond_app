from datetime import timedelta
from django.utils import timezone
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from apps.core.exceptions import ErreurMetier
from apps.core.mixins import EspaceScopedMixin
from apps.core.permissions import EstGerantOuAdmin
from .models import Facture
from .serializers import AnnulationSerializer, FactureDetailSerializer, FactureEntreeSerializer, FactureListeSerializer
from .services import annuler_facture, creer_facture
from apps.core.throttles import ThrottleCreationFacture
from drf_spectacular.utils import OpenApiExample, extend_schema


def _detail(facture):
    return Facture.objects.select_related("emise_par").prefetch_related("lignes").get(pk=facture.pk)

class FacturesView(EspaceScopedMixin, GenericAPIView):
    def get_throttles(self):
        return [ThrottleCreationFacture()] if self.request.method == "POST" else []
    @extend_schema(responses=FactureListeSerializer(many=True), description="Liste paginée des factures de l’espace autorisé.")
    def get(self, request, slug):
        qs=Facture.objects.filter(espace=self.espace).select_related("emise_par")
        q=request.query_params.get("q", "").lstrip("#").strip()
        if q: qs=qs.filter(numero__icontains=q)
        date=request.query_params.get("date", "all"); start=timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        if date=="today": qs=qs.filter(emise_le__gte=start)
        elif date=="yesterday": qs=qs.filter(emise_le__gte=start-timedelta(days=1), emise_le__lt=start)
        elif date!="all": raise ErreurMetier("Requête invalide.")
        page=self.paginate_queryset(qs)
        return self.get_paginated_response(FactureListeSerializer(page, many=True).data)
    @extend_schema(request=FactureEntreeSerializer, responses={201: FactureDetailSerializer}, examples=[OpenApiExample("Vente terrasse", value={"client":{"nom":"Client passage","telephone":""},"lignes":[{"produit":1,"quantite":2}]}, request_only=True)])
    def post(self, request, slug):
        s=FactureEntreeSerializer(data=request.data); s.is_valid(raise_exception=True)
        facture, creee=creer_facture(utilisateur=request.user, espace=self.espace, donnees=s.validated_data, cle_idempotence=request.headers.get("Idempotency-Key"))
        return Response(FactureDetailSerializer(_detail(facture)).data, status=201 if creee else 200)

class FactureDetailView(EspaceScopedMixin, GenericAPIView):
    @extend_schema(responses=FactureDetailSerializer)
    def get(self, request, slug, pk):
        facture=Facture.objects.filter(espace=self.espace, pk=pk).select_related("emise_par").prefetch_related("lignes").first()
        if not facture: raise ErreurMetier("Ressource introuvable.", 404)
        return Response(FactureDetailSerializer(facture).data)

class AnnulerView(EspaceScopedMixin, GenericAPIView):
    permission_classes=[IsAuthenticated, EstGerantOuAdmin]
    @extend_schema(request=AnnulationSerializer, responses={200: FactureDetailSerializer}, examples=[OpenApiExample("Annulation motivée", value={"raison":"Erreur de saisie"}, request_only=True)])
    def post(self, request, slug, pk):
        s=AnnulationSerializer(data=request.data); s.is_valid(raise_exception=True)
        facture=annuler_facture(utilisateur=request.user, espace=self.espace, facture_id=pk, raison=s.validated_data["raison"])
        return Response(FactureDetailSerializer(_detail(facture)).data)
