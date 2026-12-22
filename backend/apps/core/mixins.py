from rest_framework.permissions import IsAuthenticated
from apps.core.permissions import AccesEspacePermission


class EspaceScopedViewSetMixin:
    """Garantit que toute vue rattachée à `/espaces/<slug>/` vérifie l'accès utilisateur à l'espace."""

    permission_classes = [IsAuthenticated, AccesEspacePermission]
