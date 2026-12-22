from rest_framework.routers import SimpleRouter
from .views import (
    CategorieChambreAdminViewSet,
    CategorieProduitAdminViewSet,
    ChambreAdminViewSet,
    ProduitAdminViewSet,
    ProduitCatalogueViewSet,
)

# Routes scopées à un espace : /api/espaces/<slug>/produits/
espace_router = SimpleRouter()
espace_router.register("produits", ProduitCatalogueViewSet, basename="espace-produits")
urlpatterns = espace_router.urls

# Routes d'administration catalogue : /api/admin-api/...
admin_router = SimpleRouter()
admin_router.register("admin-api/categories-chambres", CategorieChambreAdminViewSet, basename="admin-categories-chambres")
admin_router.register("admin-api/chambres", ChambreAdminViewSet, basename="admin-chambres")
admin_router.register("admin-api/categories-produits", CategorieProduitAdminViewSet, basename="admin-categories-produits")
admin_router.register("admin-api/produits", ProduitAdminViewSet, basename="admin-produits")
admin_urlpatterns = admin_router.urls
