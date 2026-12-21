from django.contrib.auth import authenticate
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from apps.core.exceptions import ErreurMetier
from .models import AccesEspace, Utilisateur
from .views import _cookie


def est_admin(user):
    return bool(user.is_superuser) or AccesEspace.objects.filter(utilisateur=user, actif=True, role="admin").exists()


def exiger_admin(request):
    if not est_admin(request.user):
        raise ErreurMetier("Action réservée à l’administrateur.", 403)


class UtilisateurAdminSerializer(serializers.Serializer):
    nom = serializers.CharField(max_length=60)
    identifiant = serializers.CharField(max_length=150)
    role = serializers.ChoiceField(choices=["caissier", "gerant", "admin"])
    espaces = serializers.ListField(child=serializers.SlugField(), allow_empty=False)
    actif = serializers.BooleanField(default=True)
    mot_de_passe = serializers.CharField(min_length=10, required=False, write_only=True)


def representation(user):
    access = list(user.acces.filter(actif=True).values_list("espace__slug", "role"))
    role = "admin" if user.is_superuser else (access[0][1] if access else "caissier")
    return {"id": user.id, "nom": user.nom_public, "identifiant": user.username, "role": role, "espaces": [x[0] for x in access], "actif": user.is_active, "derniere_connexion_iso": user.last_login.isoformat() if user.last_login else None}


class ConnexionAdminView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    def post(self, request):
        identifiant = request.data.get("identifiant", "")
        mot_de_passe = request.data.get("mot_de_passe", "")
        user = authenticate(request, username=identifiant, password=mot_de_passe)
        if not user or not est_admin(user): raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)
        refresh = RefreshToken.for_user(user); response = Response({"access": str(refresh.access_token), "utilisateur": {"id": user.id, "nom": user.nom_public, "role": "admin"}}); _cookie(response, refresh)
        return response


class UtilisateursAdminView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        exiger_admin(request); q = request.query_params.get("q", "")
        users = Utilisateur.objects.prefetch_related("acces__espace").order_by("username")
        if q: users = users.filter(username__icontains=q) | users.filter(nom_affiche__icontains=q)
        return Response([representation(user) for user in users])
    def post(self, request):
        exiger_admin(request); s = UtilisateurAdminSerializer(data=request.data); s.is_valid(raise_exception=True); d=s.validated_data
        if Utilisateur.objects.filter(username=d["identifiant"]).exists(): raise ErreurMetier("Cet identifiant existe déjà.")
        user=Utilisateur(username=d["identifiant"], nom_affiche=d["nom"], is_active=d["actif"]); user.set_password(d.get("mot_de_passe") or "Temporaire-2026!"); user.save()
        for slug in d["espaces"]: AccesEspace.objects.create(utilisateur=user, espace=get_object_or_404(AccesEspace._meta.get_field("espace").remote_field.model, slug=slug), role=d["role"])
        return Response(representation(user), status=201)


class UtilisateurAdminDetailView(APIView):
    permission_classes = [IsAuthenticated]
    def patch(self, request, pk):
        exiger_admin(request); user=get_object_or_404(Utilisateur, pk=pk); s=UtilisateurAdminSerializer(data=request.data); s.is_valid(raise_exception=True); d=s.validated_data
        user.nom_affiche=d["nom"]; user.is_active=d["actif"]
        if d.get("mot_de_passe"): user.set_password(d["mot_de_passe"])
        user.save(); user.acces.all().delete()
        for slug in d["espaces"]: AccesEspace.objects.create(utilisateur=user, espace=get_object_or_404(AccesEspace._meta.get_field("espace").remote_field.model, slug=slug), role=d["role"])
        return Response(representation(user))


class SessionsAdminView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        exiger_admin(request)
        tokens=OutstandingToken.objects.select_related("user").exclude(blacklistedtoken__isnull=False).order_by("-created_at")[:100]
        return Response([{"id": t.id, "utilisateur": {"id":t.user_id,"nom":t.user.nom_public,"role":"admin" if est_admin(t.user) else "caissier"}, "espace": None, "debut_iso": t.created_at.isoformat(), "derniere_activite_iso": t.created_at.isoformat()} for t in tokens])


class RevoquerSessionView(APIView):
    permission_classes = [IsAuthenticated]
    def post(self, request, pk):
        exiger_admin(request); token=get_object_or_404(OutstandingToken, pk=pk); BlacklistedToken.objects.get_or_create(token=token); return Response(status=204)
