from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.authentication import SessionAuthentication
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.audit.models import JournalAudit
from apps.audit.services import journaliser
from apps.core.exceptions import ErreurMetier
from apps.core.permissions import EstAdministrateur, est_admin, est_directeur_ou_admin
from apps.core.throttles import ThrottleConnexion
from apps.espaces.models import Espace
from .models import AccesEspace, SessionUtilisateur, Utilisateur
from .serializers import (
    ConnexionAdminSerializer,
    ConnexionSerializer,
    SessionAdminSerializer,
    UtilisateurAdminEcritureSerializer,
    UtilisateurAdminLectureSerializer,
)
from .services import (
    creer_utilisateur_admin,
    enregistrer_session,
    modifier_utilisateur_admin,
)


def _verifier_origine(request):
    origin = request.headers.get("Origin")
    if not origin:
        return
    allowed = set(settings.CSRF_TRUSTED_ORIGINS)
    same = f"{'https' if request.is_secure() else 'http'}://{request.get_host()}"
    if origin != same and origin not in allowed:
        raise ErreurMetier("Origine de requête non autorisée.", 403)


@method_decorator(ensure_csrf_cookie, name="csrf")
@method_decorator(csrf_protect, name="connexion")
@method_decorator(csrf_protect, name="connexion_admin")
@method_decorator(csrf_protect, name="deconnexion")
class AuthViewSet(viewsets.ViewSet):
    """Authentification unique par session Django (cookies HttpOnly + CSRF)."""

    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication]
    serializer_class = ConnexionSerializer

    def get_throttles(self):
        if self.action in {"connexion", "connexion_admin"}:
            return [ThrottleConnexion()]
        return super().get_throttles()

    @extend_schema(responses={200: {"type": "object"}}, description="Pose le cookie csrftoken.")
    @action(detail=False, methods=["get"], url_path="csrf")
    def csrf(self, request):
        return Response({"ok": True})

    @extend_schema(
        responses={200: {"type": "object"}},
        description="Retourne la session courante si authentifiée (401 sinon).",
    )
    @action(
        detail=False,
        methods=["get"],
        url_path="session",
        permission_classes=[IsAuthenticated],
    )
    def session(self, request):
        if not request.user or not request.user.is_authenticated or not request.user.is_active:
            raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        suivi = (
            SessionUtilisateur.objects.select_related("espace")
            .filter(session_id=request.session.session_key, utilisateur=request.user)
            .first()
        )
        role = suivi.role if suivi else ("admin" if est_admin(request.user) else "caissier")
        if role == AccesEspace.Role.ADMIN or role == AccesEspace.Role.GERANT:
            peut_annuler = True
        elif role == AccesEspace.Role.DIRECTEUR:
            peut_annuler = False
        elif suivi and suivi.espace_id:
            acces = AccesEspace.objects.filter(
                utilisateur=request.user, espace_id=suivi.espace_id, actif=True
            ).first()
            peut_annuler = bool(acces and acces.autorise_annulation)
        else:
            peut_annuler = False
        return Response(
            {
                "utilisateur": {
                    "id": request.user.id,
                    "nom": request.user.nom_public,
                    "role": role,
                    "peut_annuler_factures": peut_annuler,
                },
                "espace": suivi.espace.slug if (suivi and suivi.espace) else None,
            }
        )

    @extend_schema(
        request=ConnexionSerializer,
        responses={200: {"type": "object"}},
        examples=[
            OpenApiExample(
                "Connexion espace",
                value={"espace": "terrasse", "identifiant": "demo-gerant", "mot_de_passe": "Demo-EspacePro-2026!"},
                request_only=True,
            )
        ],
    )
    @action(detail=False, methods=["post"], url_path="connexion")
    def connexion(self, request):
        _verifier_origine(request)
        serializer = ConnexionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        user = authenticate(request, username=d["identifiant"], password=d["mot_de_passe"])
        if not user or not user.is_active:
            journaliser(
                JournalAudit.Action.CONNEXION_ECHEC,
                identifiant_saisi=d["identifiant"],
                request=request,
            )
            raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)

        if d["espace"] == "direction":
            dir_espace = Espace.objects.filter(slug="direction", actif=True).first()
            if not dir_espace or not est_directeur_ou_admin(user):
                journaliser(
                    JournalAudit.Action.ACCES_REFUSE,
                    user,
                    espace=dir_espace,
                    request=request,
                    details={"espace": "direction"},
                )
                raise ErreurMetier("Vous n’avez pas accès à cet espace.", 403)
            role = AccesEspace.Role.ADMIN if est_admin(user) else AccesEspace.Role.DIRECTEUR
            login(request, user)
            enregistrer_session(request, user, role=role, espace=dir_espace)
            journaliser(
                JournalAudit.Action.CONNEXION_OK,
                user,
                espace=dir_espace,
                request=request,
                details={"espace": dir_espace.slug},
            )
            return Response(
                {
                    "utilisateur": {
                        "id": user.id,
                        "nom": user.nom_public,
                        "role": role,
                        "peut_annuler_factures": False,
                    },
                    "espace": dir_espace.slug,
                }
            )

        acces = (
            AccesEspace.objects.select_related("espace")
            .filter(
                utilisateur=user,
                actif=True,
                espace__actif=True,
                espace__slug=d["espace"],
            )
            .first()
        )
        if not acces:
            journaliser(
                JournalAudit.Action.ACCES_REFUSE,
                user,
                request=request,
                details={"espace": d["espace"]},
            )
            raise ErreurMetier("Vous n’avez pas accès à cet espace.", 403)

        login(request, user)
        enregistrer_session(request, user, role=acces.role, espace=acces.espace)
        journaliser(JournalAudit.Action.CONNEXION_OK, user, acces.espace, request=request)
        return Response(
            {
                "utilisateur": {
                    "id": user.id,
                    "nom": user.nom_public,
                    "role": acces.role,
                    "peut_annuler_factures": acces.autorise_annulation,
                },
                "espace": acces.espace.slug,
            }
        )

    @extend_schema(
        request=ConnexionAdminSerializer,
        responses={200: {"type": "object"}},
        description="Connexion dédiée à l'interface d'administration (rôle admin requis).",
    )
    @action(detail=False, methods=["post"], url_path="connexion-admin")
    def connexion_admin(self, request):
        _verifier_origine(request)
        serializer = ConnexionAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data

        user = authenticate(request, username=d["identifiant"], password=d["mot_de_passe"])
        if not user or not user.is_active:
            journaliser(
                JournalAudit.Action.CONNEXION_ECHEC,
                identifiant_saisi=d["identifiant"],
                request=request,
                details={"interface": "admin"},
            )
            raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)

        if not est_admin(user):
            journaliser(
                JournalAudit.Action.ACCES_REFUSE,
                user,
                request=request,
                details={"interface": "admin"},
            )
            raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)

        login(request, user)
        enregistrer_session(request, user, role=AccesEspace.Role.ADMIN, espace=None)
        journaliser(
            JournalAudit.Action.CONNEXION_OK,
            user,
            request=request,
            details={"interface": "admin"},
        )
        return Response(
            {
                "utilisateur": {
                    "id": user.id,
                    "nom": user.nom_public,
                    "role": AccesEspace.Role.ADMIN,
                }
            }
        )

    @extend_schema(responses={204: None})
    @action(detail=False, methods=["post"], url_path="deconnexion")
    def deconnexion(self, request):
        _verifier_origine(request)
        acteur = getattr(request, "user", None)
        if acteur and acteur.is_authenticated:
            suivi = (
                SessionUtilisateur.objects.select_related("espace")
                .filter(session_id=request.session.session_key)
                .first()
            )
            journaliser(
                JournalAudit.Action.DECONNEXION,
                acteur=acteur,
                espace=suivi.espace if suivi else None,
                request=request,
            )
        logout(request)
        response = Response(status=status.HTTP_204_NO_CONTENT)
        response.delete_cookie(settings.SESSION_COOKIE_NAME, samesite=settings.SESSION_COOKIE_SAMESITE)
        return response


@extend_schema_view(
    retrieve=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
    partial_update=extend_schema(parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)]),
)
class UtilisateurAdminViewSet(viewsets.ViewSet):
    """CRUD (hors suppression) des utilisateurs de l'établissement."""

    permission_classes = [IsAuthenticated, EstAdministrateur]

    def _queryset(self):
        return Utilisateur.objects.prefetch_related("acces__espace").order_by("username")

    @extend_schema(responses={200: UtilisateurAdminLectureSerializer(many=True)})
    def list(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) > 80:
            raise ErreurMetier("Requête de recherche trop longue.")
        qs = self._queryset()
        if q:
            qs = qs.filter(Q(username__icontains=q) | Q(nom_affiche__icontains=q)).distinct()
        return Response(UtilisateurAdminLectureSerializer(qs, many=True).data)

    @extend_schema(responses={200: UtilisateurAdminLectureSerializer})
    def retrieve(self, request, pk=None):
        user = get_object_or_404(self._queryset(), pk=pk)
        return Response(UtilisateurAdminLectureSerializer(user).data)

    @extend_schema(
        request=UtilisateurAdminEcritureSerializer,
        responses={201: UtilisateurAdminLectureSerializer},
    )
    def create(self, request):
        serializer = UtilisateurAdminEcritureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = creer_utilisateur_admin(serializer.validated_data)
        return Response(
            UtilisateurAdminLectureSerializer(user).data,
            status=status.HTTP_201_CREATED,
        )

    @extend_schema(
        request=UtilisateurAdminEcritureSerializer,
        responses={200: UtilisateurAdminLectureSerializer},
    )
    def partial_update(self, request, pk=None):
        user = get_object_or_404(self._queryset(), pk=pk)
        serializer = UtilisateurAdminEcritureSerializer(
            instance=user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        user = modifier_utilisateur_admin(user, serializer.validated_data, request.user)
        return Response(UtilisateurAdminLectureSerializer(user).data)


class SessionAdminViewSet(viewsets.ReadOnlyModelViewSet):
    """Supervision et révocation immédiate des sessions Django actives."""

    permission_classes = [IsAuthenticated, EstAdministrateur]
    serializer_class = SessionAdminSerializer
    pagination_class = None

    def get_queryset(self):
        return (
            SessionUtilisateur.objects.select_related("utilisateur", "espace", "session")
            .filter(session__expire_date__gt=timezone.now(), utilisateur__is_active=True)
            .order_by("-derniere_activite")[:200]
        )

    @extend_schema(responses={204: None})
    @action(detail=True, methods=["post"], url_path="revoquer")
    def revoquer(self, request, pk=None):
        suivi = get_object_or_404(SessionUtilisateur.objects.select_related("session", "utilisateur"), pk=pk)
        # Supprimer la session Django révoque immédiatement l'accès et supprime le suivi en cascade.
        suivi.session.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
