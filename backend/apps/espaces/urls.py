from django.urls import path
from .views import EspacesView
urlpatterns=[path("espaces/", EspacesView.as_view())]
