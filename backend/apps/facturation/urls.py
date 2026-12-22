from rest_framework.routers import SimpleRouter
from .views import FactureViewSet

router = SimpleRouter()
router.register("factures", FactureViewSet, basename="espace-factures")

urlpatterns = router.urls
