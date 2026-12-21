from django.conf import settings
from django.contrib.auth import authenticate
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken, TokenError, UntypedToken
from drf_spectacular.utils import OpenApiExample, extend_schema
from apps.audit.models import JournalAudit
from apps.audit.services import journaliser
from apps.core.exceptions import ErreurMetier
from .models import AccesEspace, Utilisateur
from .serializers import ConnexionSerializer
from apps.core.throttles import ThrottleConnexion

COOKIE="refresh"

def _cookie(response, token):
    response.set_cookie(COOKIE, str(token), max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()), httponly=True, secure=not settings.DEBUG, samesite="Strict", path="/api/auth/")

def _csrf(request):
    if request.headers.get("X-Requested-With") != "XMLHttpRequest": raise ErreurMetier("Requête non autorisée.", 403)
    origin=request.headers.get("Origin")
    allowed=set(settings.CSRF_TRUSTED_ORIGINS)
    if origin and origin not in allowed and origin != f"{'https' if request.is_secure() else 'http'}://{request.get_host()}": raise ErreurMetier("Requête non autorisée.", 403)

class ConnexionView(APIView):
    permission_classes=[AllowAny]; authentication_classes=[]
    throttle_classes=[ThrottleConnexion]
    @extend_schema(request=ConnexionSerializer, responses={200: {"type": "object"}}, examples=[OpenApiExample("Connexion de démonstration", value={"espace":"terrasse","identifiant":"demo-gerant","mot_de_passe":"Demo-EspacePro-2026!"}, request_only=True), OpenApiExample("Session", value={"access":"<jwt-access>","utilisateur":{"id":1,"nom":"Gérant Démo","role":"gerant"}}, response_only=True)])
    def post(self, request):
        data=ConnexionSerializer(data=request.data); data.is_valid(raise_exception=True); d=data.validated_data
        user=authenticate(request, username=d["identifiant"], password=d["mot_de_passe"])
        if not user or not user.is_active:
            journaliser(JournalAudit.Action.CONNEXION_ECHEC, identifiant_saisi=d["identifiant"], request=request)
            raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)
        acces=AccesEspace.objects.select_related("espace").filter(utilisateur=user, actif=True, espace__actif=True, espace__slug=d["espace"]).first()
        if not acces:
            journaliser(JournalAudit.Action.ACCES_REFUSE, user, request=request, details={"espace": d["espace"]})
            raise ErreurMetier("Vous n’avez pas accès à cet espace.", 403)
        refresh=RefreshToken.for_user(user); response=Response({"access": str(refresh.access_token), "utilisateur": {"id": user.id, "nom": user.nom_public, "role": acces.role}}); _cookie(response, refresh)
        journaliser(JournalAudit.Action.CONNEXION_OK, user, acces.espace, request=request)
        return response

class RafraichirView(APIView):
    permission_classes=[AllowAny]; authentication_classes=[]
    @extend_schema(responses={200: {"type":"object"}}, description="Utilise le cookie refresh et X-Requested-With: XMLHttpRequest.")
    def post(self, request):
        _csrf(request); raw=request.COOKIES.get(COOKIE)
        if not raw: raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        try: token=RefreshToken(raw)
        except TokenError as exc:
            # Un refresh déjà roté est un indice de rejeu : révoquer la famille connue.
            try:
                payload=UntypedToken(raw, verify=False).payload
                user_id=payload.get("user_id")
                user=Utilisateur.objects.filter(pk=user_id).first()
                if user:
                    for outstanding in OutstandingToken.objects.filter(user=user):
                        BlacklistedToken.objects.get_or_create(token=outstanding)
                    journaliser(JournalAudit.Action.ACCES_REFUSE, user, details={"motif":"rejeu_refresh"}, request=request)
            except TokenError:
                pass
            raise ErreurMetier("Session expirée. Reconnectez-vous.", 401) from exc
        user=Utilisateur.objects.filter(pk=token["user_id"], is_active=True).first()
        if not user: raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        try: token.blacklist()
        except TokenError: pass
        fresh=RefreshToken.for_user(user); response=Response({"access": str(fresh.access_token)}); _cookie(response, fresh)
        return response

class DeconnexionView(APIView):
    """Route cookie volontairement sans access token ; SEC-03 protège le flux."""
    permission_classes=[AllowAny]; authentication_classes=[]
    @extend_schema(responses={204: None}, description="Révoque le cookie refresh de démonstration.")
    def post(self, request):
        _csrf(request); raw=request.COOKIES.get(COOKIE)
        if raw:
            try:
                token=RefreshToken(raw); token.blacklist(); journaliser(JournalAudit.Action.DECONNEXION)
            except TokenError: pass
        response=Response(status=204); response.delete_cookie(COOKIE, path="/api/auth/")
        return response
