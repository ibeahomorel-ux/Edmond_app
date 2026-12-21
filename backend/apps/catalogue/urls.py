from django.urls import path
from .views import ProduitsView
urlpatterns=[path("produits/", ProduitsView.as_view())]
