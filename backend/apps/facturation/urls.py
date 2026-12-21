from django.urls import path
from .views import AnnulerView, FactureDetailView, FacturesView
urlpatterns=[path("factures/", FacturesView.as_view()), path("factures/<int:pk>/", FactureDetailView.as_view()), path("factures/<int:pk>/annuler/", AnnulerView.as_view())]
