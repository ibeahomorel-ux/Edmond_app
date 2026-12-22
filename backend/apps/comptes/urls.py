from rest_framework.routers import SimpleRouter
from .views import AuthViewSet, SessionAdminViewSet, UtilisateurAdminViewSet

router = SimpleRouter()
router.register("auth", AuthViewSet, basename="auth")
router.register("admin-api/utilisateurs", UtilisateurAdminViewSet, basename="admin-utilisateurs")
router.register("admin-api/sessions", SessionAdminViewSet, basename="admin-sessions")

urlpatterns = router.urls
