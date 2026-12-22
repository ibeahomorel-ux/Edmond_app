from drf_spectacular.utils import extend_schema
from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from apps.core.exceptions import ErreurMetier
from .models import Etablissement
from .serializers import EtablissementSerializer


class EtablissementViewSet(viewsets.ViewSet):
    """Retourne les informations publiques de l'établissement (singleton)."""

    permission_classes = [AllowAny]

    @extend_schema(responses={200: EtablissementSerializer})
    def list(self, request):
        etablissement = Etablissement.objects.first()
        if not etablissement:
            raise ErreurMetier("Ressource introuvable.", 404)
        return Response(EtablissementSerializer(etablissement).data)
