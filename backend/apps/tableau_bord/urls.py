from django.urls import path
from .views import EvolutionView, TableauBordView
urlpatterns=[path("tableau-de-bord/", TableauBordView.as_view()), path("tableau-de-bord/evolution/", EvolutionView.as_view())]
