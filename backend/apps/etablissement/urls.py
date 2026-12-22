from rest_framework.routers import SimpleRouter
from .views import EtablissementViewSet

router = SimpleRouter()
router.register("etablissement", EtablissementViewSet, basename="etablissement")

urlpatterns = router.urls
