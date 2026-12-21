from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Etablissement
class EtablissementView(APIView):
    permission_classes=[AllowAny]
    def get(self, request):
        x=Etablissement.objects.first()
        if not x: return Response({"erreur":"Ressource introuvable."}, status=404)
        return Response({k:getattr(x,k) for k in ["nom","slogan","adresse","ville","telephone"]})
