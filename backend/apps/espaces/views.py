from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import Espace
class EspacesView(APIView):
    permission_classes=[AllowAny]
    def get(self, request):
        spaces=Espace.objects.filter(actif=True).prefetch_related("categories")
        return Response([{**{k:getattr(x,k) for k in ["slug","nom","nom_court","titre","icone","type","description"]}, "categories":[c.nom for c in x.categories.all()]} for x in spaces])
