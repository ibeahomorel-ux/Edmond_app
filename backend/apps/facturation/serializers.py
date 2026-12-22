import re

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin
from .models import Facture

NOM_CLIENT_RE = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+(?:[ '\u2019-][A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+)*$")
TELEPHONE_CG_RE = re.compile(r"^0[456]\d{7}$")


def normaliser_et_valider_nom_client(value):
    """Nettoie les espaces inutiles et vérifie que le nom ne contient que des lettres françaises."""
    if value is None:
        return ""
    normalise = " ".join(str(value).split())
    if not normalise:
        return ""
    if not NOM_CLIENT_RE.match(normalise):
        raise serializers.ValidationError(
            "Le nom du client doit contenir uniquement des lettres (espaces et accents français autorisés, sans chiffres ni caractères spéciaux)."
        )
    return normalise


def normaliser_et_valider_telephone_cg(value):
    """Valide et normalise un numéro congolais à 9 chiffres commençant par 04, 05 ou 06."""
    if value is None:
        return ""
    raw = str(value).strip()
    if not raw:
        return ""
    if re.search(r"[^0-9\s]", raw):
        raise serializers.ValidationError(
            "Le numéro de téléphone doit contenir uniquement des chiffres (ex. 066123456)."
        )
    normalise = re.sub(r"\s+", "", raw)
    if not TELEPHONE_CG_RE.match(normalise):
        raise serializers.ValidationError(
            "Numéro de téléphone congolais invalide : 9 chiffres commençant par 04, 05 ou 06 (ex. 066123456)."
        )
    return normalise


class LigneEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    produit = serializers.IntegerField(
        min_value=1, error_messages={"invalid": "Produit inconnu ou indisponible."}
    )
    quantite = serializers.IntegerField(
        min_value=1,
        max_value=99,
        error_messages={
            "min_value": "Quantité invalide.",
            "max_value": "Quantité invalide.",
            "invalid": "Quantité invalide.",
        },
    )


class ClientEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(
        max_length=80, required=False, allow_blank=True, default="", trim_whitespace=False
    )
    telephone = serializers.CharField(
        max_length=30, required=False, allow_blank=True, default="", trim_whitespace=False
    )

    def validate_nom(self, value):
        return normaliser_et_valider_nom_client(value)

    def validate_telephone(self, value):
        return normaliser_et_valider_telephone_cg(value)


class FactureEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    client = ClientEntreeSerializer(required=False, default=dict)
    lignes = LigneEntreeSerializer(many=True, allow_empty=False, max_length=50)

    def validate_lignes(self, value):
        if len({ligne["produit"] for ligne in value}) != len(value):
            raise serializers.ValidationError("Un produit ne peut apparaître qu’une seule fois.")
        return value

    def validate(self, value):
        if not value.get("lignes"):
            raise serializers.ValidationError("La facture est vide.")
        return value


class AnnulationSerializer(StrictSerializerMixin, serializers.Serializer):
    raison = serializers.CharField(max_length=120, trim_whitespace=True)

    def validate_raison(self, value):
        if not value.strip():
            raise serializers.ValidationError("La raison de l’annulation est obligatoire.")
        return value


class FactureListeSerializer(serializers.ModelSerializer):
    date_iso = serializers.DateTimeField(source="emise_le")

    class Meta:
        model = Facture
        fields = ["id", "numero", "date_iso", "total", "statut"]


class FactureDetailSerializer(serializers.ModelSerializer):
    date_iso = serializers.DateTimeField(source="emise_le")
    client = serializers.SerializerMethodField()
    serveur = serializers.CharField(source="emise_par.nom_public", read_only=True)
    lignes = serializers.SerializerMethodField()
    annulation = serializers.SerializerMethodField()

    class Meta:
        model = Facture
        fields = [
            "id",
            "numero",
            "date_iso",
            "statut",
            "client",
            "serveur",
            "lignes",
            "total",
            "annulation",
        ]

    @extend_schema_field(serializers.DictField())
    def get_client(self, obj):
        return {"nom": obj.client_nom, "telephone": obj.client_telephone}

    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_lignes(self, obj):
        return [
            {"nom": x.nom, "quantite": x.quantite, "prix": x.prix_unitaire}
            for x in obj.lignes.all()
        ]

    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_annulation(self, obj):
        return (
            None
            if obj.statut == Facture.Statut.PAYEE
            else {"raison": obj.annulation_raison, "date_iso": obj.annulee_le.isoformat()}
        )
