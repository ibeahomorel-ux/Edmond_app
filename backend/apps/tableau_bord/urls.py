from django.urls import path
from rest_framework.routers import SimpleRouter
from .views import DirectionTableauBordView, TableauBordGlobalViewSet, TableauBordViewSet

router = SimpleRouter()
router.register("tableau-de-bord", TableauBordViewSet, basename="espace-tableau-de-bord")

urlpatterns = router.urls

global_router = SimpleRouter()
global_router.register("tableau-de-bord", TableauBordGlobalViewSet, basename="global-tableau-de-bord")
global_urlpatterns = [
    *global_router.urls,
    path("direction/tableau-de-bord/", DirectionTableauBordView.as_view(), name="direction-tableau-de-bord"),
]
