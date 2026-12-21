from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/", include("apps.comptes.urls")),
    path("api/", include("apps.etablissement.urls")),
    path("api/", include("apps.espaces.urls")),
    path("api/espaces/<slug:slug>/", include("apps.catalogue.urls")),
    path("api/espaces/<slug:slug>/", include("apps.facturation.urls")),
    path("api/espaces/<slug:slug>/", include("apps.tableau_bord.urls")),
]

if settings.DEBUG:
    urlpatterns.append(path("api/schema/", SpectacularAPIView.as_view(), name="schema"))
