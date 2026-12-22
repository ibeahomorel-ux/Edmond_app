from rest_framework.routers import SimpleRouter
from .views import TableauBordViewSet

router = SimpleRouter()
router.register("tableau-de-bord", TableauBordViewSet, basename="espace-tableau-de-bord")

urlpatterns = router.urls
