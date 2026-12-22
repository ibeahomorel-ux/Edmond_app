from rest_framework import viewsets
from rest_framework.permissions import AllowAny
from .models import Espace
from .serializers import EspaceSerializer


class EspaceViewSet(viewsets.ReadOnlyModelViewSet):
    """Liste publique des espaces de travail actifs et de leurs catégories."""

    permission_classes = [AllowAny]
    serializer_class = EspaceSerializer
    lookup_field = "slug"
    pagination_class = None

    def get_queryset(self):
        return Espace.objects.filter(actif=True).prefetch_related("categories")
