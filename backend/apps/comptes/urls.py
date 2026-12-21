from django.urls import path
from .views import ConnexionView, DeconnexionView, RafraichirView
from .admin_api import ConnexionAdminView, RevoquerSessionView, SessionsAdminView, UtilisateurAdminDetailView, UtilisateursAdminView
urlpatterns=[path("auth/connexion/", ConnexionView.as_view()), path("auth/connexion-admin/", ConnexionAdminView.as_view()), path("auth/rafraichir/", RafraichirView.as_view()), path("auth/deconnexion/", DeconnexionView.as_view()), path("admin-api/utilisateurs/", UtilisateursAdminView.as_view()), path("admin-api/utilisateurs/<int:pk>/", UtilisateurAdminDetailView.as_view()), path("admin-api/sessions/", SessionsAdminView.as_view()), path("admin-api/sessions/<int:pk>/revoquer/", RevoquerSessionView.as_view())]
