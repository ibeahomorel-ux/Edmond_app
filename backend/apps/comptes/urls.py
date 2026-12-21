from django.urls import path
from .views import ConnexionView, DeconnexionView, RafraichirView
urlpatterns=[path("auth/connexion/", ConnexionView.as_view()), path("auth/rafraichir/", RafraichirView.as_view()), path("auth/deconnexion/", DeconnexionView.as_view())]
