from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin
from .models import Facture


class LigneEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    produit=serializers.IntegerField(min_value=1, error_messages={"invalid":"Produit inconnu ou indisponible."}); quantite=serializers.IntegerField(min_value=1, max_value=99, error_messages={"min_value":"Quantité invalide.","max_value":"Quantité invalide.","invalid":"Quantité invalide."})


class ClientEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    nom=serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    telephone=serializers.RegexField(r"^[0-9 +\-]{0,30}$", required=False, allow_blank=True, default="")


class FactureEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    client=ClientEntreeSerializer(required=False, default=dict)
    lignes=LigneEntreeSerializer(many=True, allow_empty=False, max_length=50)
    def validate_lignes(self, value):
        if len({ligne["produit"] for ligne in value}) != len(value): raise serializers.ValidationError("Un produit ne peut apparaître qu’une seule fois.")
        return value

    def validate(self, value):
        if not value.get("lignes"):
            raise serializers.ValidationError("La facture est vide.")
        return value


class AnnulationSerializer(StrictSerializerMixin, serializers.Serializer):
    raison=serializers.CharField(max_length=120, trim_whitespace=True)
    def validate_raison(self, value):
        if not value.strip(): raise serializers.ValidationError("La raison de l’annulation est obligatoire.")
        return value


class FactureListeSerializer(serializers.ModelSerializer):
    date_iso=serializers.DateTimeField(source="emise_le")
    class Meta: model=Facture; fields=["id", "numero", "date_iso", "total", "statut"]


class FactureDetailSerializer(serializers.ModelSerializer):
    date_iso=serializers.DateTimeField(source="emise_le")
    client=serializers.SerializerMethodField(); serveur=serializers.CharField(source="emise_par.nom_public", read_only=True)
    lignes=serializers.SerializerMethodField(); annulation=serializers.SerializerMethodField()
    class Meta: model=Facture; fields=["id", "numero", "date_iso", "statut", "client", "serveur", "lignes", "total", "annulation"]
    @extend_schema_field(serializers.DictField())
    def get_client(self, obj): return {"nom": obj.client_nom, "telephone": obj.client_telephone}
    @extend_schema_field(serializers.ListField(child=serializers.DictField()))
    def get_lignes(self, obj): return [{"nom": x.nom, "quantite": x.quantite, "prix": x.prix_unitaire} for x in obj.lignes.all()]
    @extend_schema_field(serializers.DictField(allow_null=True))
    def get_annulation(self, obj): return None if obj.statut == Facture.Statut.PAYEE else {"raison": obj.annulation_raison, "date_iso": obj.annulee_le.isoformat()}
