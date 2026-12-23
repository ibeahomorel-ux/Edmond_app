from django.conf import settings
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.catalogue.urls import admin_urlpatterns as catalogue_admin_urls
from apps.tableau_bord.urls import global_urlpatterns as tableau_bord_global_urls

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/", include("apps.comptes.urls")),
    path("api/", include("apps.etablissement.urls")),
    path("api/", include("apps.espaces.urls")),
    path("api/", include(catalogue_admin_urls)),
    path("api/", include(tableau_bord_global_urls)),
    path("api/espaces/<slug:slug>/", include("apps.catalogue.urls")),
    path("api/espaces/<slug:slug>/", include("apps.facturation.urls")),
    path("api/espaces/<slug:slug>/", include("apps.tableau_bord.urls")),
]

if settings.DEBUG:
    urlpatterns += [
        path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
        path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    ]
