from rest_framework.routers import SimpleRouter
from .views import EspaceViewSet

router = SimpleRouter()
router.register("espaces", EspaceViewSet, basename="espaces")

urlpatterns = router.urls
