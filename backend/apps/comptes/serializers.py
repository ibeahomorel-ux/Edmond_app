import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin
from apps.espaces.models import Espace
from .models import AccesEspace, SessionUtilisateur, Utilisateur

IDENTIFIANT_RE = re.compile(r"^[a-z0-9._-]{3,30}$")


class ConnexionSerializer(StrictSerializerMixin, serializers.Serializer):
    espace = serializers.SlugField(max_length=40)
    identifiant = serializers.CharField(max_length=150)
    mot_de_passe = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate(self, value):
        if not value.get("identifiant", "").strip() or not value.get("mot_de_passe"):
            raise serializers.ValidationError("Saisissez votre identifiant et votre mot de passe.")
        value["identifiant"] = value["identifiant"].strip()
        return value


class ConnexionAdminSerializer(StrictSerializerMixin, serializers.Serializer):
    identifiant = serializers.CharField(max_length=150)
    mot_de_passe = serializers.CharField(max_length=128, trim_whitespace=False)

    def validate(self, value):
        if not value.get("identifiant", "").strip() or not value.get("mot_de_passe"):
            raise serializers.ValidationError("Saisissez votre identifiant et votre mot de passe.")
        value["identifiant"] = value["identifiant"].strip()
        return value


class UtilisateurResumeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    role = serializers.CharField()


class UtilisateurAdminLectureSerializer(serializers.ModelSerializer):
    nom = serializers.CharField(source="nom_public")
    identifiant = serializers.CharField(source="username")
    role = serializers.SerializerMethodField()
    espaces = serializers.SerializerMethodField()
    peut_annuler_factures = serializers.SerializerMethodField()
    actif = serializers.BooleanField(source="is_active")
    derniere_connexion_iso = serializers.SerializerMethodField()

    class Meta:
        model = Utilisateur
        fields = [
            "id",
            "nom",
            "identifiant",
            "role",
            "espaces",
            "peut_annuler_factures",
            "actif",
            "derniere_connexion_iso",
        ]

    def _acces_actifs(self, obj):
        return [a for a in obj.acces.all() if a.actif]

    @extend_schema_field(serializers.CharField())
    def get_role(self, obj):
        if obj.is_superuser:
            return AccesEspace.Role.ADMIN
        acces = self._acces_actifs(obj)
        roles = {a.role for a in acces}
        if AccesEspace.Role.ADMIN in roles:
            return AccesEspace.Role.ADMIN
        if AccesEspace.Role.DIRECTEUR in roles:
            return AccesEspace.Role.DIRECTEUR
        if AccesEspace.Role.GERANT in roles:
            return AccesEspace.Role.GERANT
        return AccesEspace.Role.CAISSIER

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_espaces(self, obj):
        return [a.espace.slug for a in self._acces_actifs(obj)]

    @extend_schema_field(serializers.BooleanField())
    def get_peut_annuler_factures(self, obj):
        role = self.get_role(obj)
        if role in {AccesEspace.Role.GERANT, AccesEspace.Role.ADMIN}:
            return True
        return any(a.peut_annuler_factures for a in self._acces_actifs(obj))

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_derniere_connexion_iso(self, obj):
        return obj.last_login.isoformat() if obj.last_login else None


class UtilisateurAdminEcritureSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(max_length=60, trim_whitespace=True)
    identifiant = serializers.CharField(max_length=30, trim_whitespace=True)
    role = serializers.ChoiceField(choices=AccesEspace.Role.choices)
    espaces = serializers.ListField(
        child=serializers.SlugField(max_length=40),
        required=False,
        default=list,
    )
    peut_annuler_factures = serializers.BooleanField(required=False, default=False)
    actif = serializers.BooleanField(required=False, default=True)
    mot_de_passe = serializers.CharField(
        max_length=128, required=False, write_only=True, trim_whitespace=False
    )

    def validate_nom(self, value):
        if not value.strip():
            raise serializers.ValidationError("Le nom est obligatoire.")
        return value.strip()

    def validate_identifiant(self, value):
        lowered = value.strip().lower()
        if not IDENTIFIANT_RE.match(lowered):
            raise serializers.ValidationError(
                "Identifiant invalide : 3 à 30 caractères (minuscules, chiffres, . _ -)."
            )
        return lowered

    def validate_espaces(self, value):
        unique = list(dict.fromkeys(value))
        if unique:
            existants = set(
                Espace.objects.filter(slug__in=unique, actif=True).values_list("slug", flat=True)
            )
            inconnus = [slug for slug in unique if slug not in existants]
            if inconnus:
                raise serializers.ValidationError(
                    f"Espace(s) introuvable(s) : {', '.join(inconnus)}."
                )
        return unique

    def validate_mot_de_passe(self, value):
        if len(value) < 10:
            raise serializers.ValidationError(
                "Le mot de passe doit contenir au moins 10 caractères."
            )
        try:
            validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages[0]) from exc
        return value

    def validate(self, attrs):
        is_create = self.instance is None
        if is_create and not attrs.get("mot_de_passe"):
            raise serializers.ValidationError(
                {"mot_de_passe": "Le mot de passe initial est obligatoire (10 caractères minimum)."}
            )
        role = attrs.get("role")
        if role is None and self.instance is not None:
            role = UtilisateurAdminLectureSerializer(self.instance).data["role"]
        espaces = attrs.get("espaces")
        if espaces is None and self.instance is not None:
            espaces = [a.espace.slug for a in self.instance.acces.filter(actif=True)]
        if role == AccesEspace.Role.DIRECTEUR:
            dir_slugs = set(
                Espace.objects.filter(type=Espace.Type.DIRECTION, actif=True).values_list("slug", flat=True)
            )
            if "espaces" in attrs and dir_slugs and not (set(espaces) & dir_slugs):
                raise serializers.ValidationError(
                    {"espaces": "Cochez l’espace Direction pour un compte Directeur."}
                )
            if is_create and not espaces and dir_slugs:
                attrs["espaces"] = sorted(dir_slugs)
        elif role in {AccesEspace.Role.CAISSIER, AccesEspace.Role.GERANT}:
            dir_selected = list(
                Espace.objects.filter(slug__in=espaces, type=Espace.Type.DIRECTION).values_list("slug", flat=True)
            )
            if dir_selected:
                raise serializers.ValidationError(
                    {"espaces": "L’espace Direction est réservé au rôle Directeur."}
                )
            if not espaces:
                raise serializers.ValidationError(
                    {"espaces": "Choisissez au moins un espace pour cet utilisateur."}
                )
        return attrs


class SessionAdminSerializer(serializers.ModelSerializer):
    utilisateur = serializers.SerializerMethodField()
    espace = serializers.SerializerMethodField()
    debut_iso = serializers.DateTimeField(source="debut")
    derniere_activite_iso = serializers.DateTimeField(source="derniere_activite")

    class Meta:
        model = SessionUtilisateur
        fields = ["id", "utilisateur", "espace", "debut_iso", "derniere_activite_iso"]

    @extend_schema_field(UtilisateurResumeSerializer())
    def get_utilisateur(self, obj):
        return {
            "id": obj.utilisateur_id,
            "nom": obj.utilisateur.nom_public,
            "role": obj.role,
        }

    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_espace(self, obj):
        return obj.espace.slug if obj.espace else None
