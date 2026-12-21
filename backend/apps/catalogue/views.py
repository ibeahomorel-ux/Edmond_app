from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from apps.core.mixins import EspaceScopedMixin
from apps.core.pagination import PaginationProduits
from .models import Produit


class ProduitsView(EspaceScopedMixin, GenericAPIView):
    pagination_class=PaginationProduits
    def get(self, request, slug):
        qs=Produit.objects.filter(espace=self.espace, actif=True).select_related("categorie")
        categorie=request.query_params.get("categorie")
        if categorie: qs=qs.filter(categorie__nom=categorie)
        q=request.query_params.get("q", "")
        if len(q)>80: return Response({"erreur":"Requête invalide."}, status=400)
        if q: qs=qs.filter(nom__icontains=q)
        page=self.paginate_queryset(qs)
        return self.get_paginated_response([{"id":x.id,"nom":x.nom,"prix":x.prix,"categorie":x.categorie.nom} for x in page])
