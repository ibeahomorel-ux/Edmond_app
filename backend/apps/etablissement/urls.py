from django.urls import path
from .views import EtablissementView
urlpatterns=[path("etablissement/", EtablissementView.as_view())]
