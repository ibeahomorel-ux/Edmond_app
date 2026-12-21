from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin
from .models import Facture


class LigneEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    produit=serializers.IntegerField(min_value=1); quantite=serializers.IntegerField(min_value=1, max_value=99)


class ClientEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    nom=serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    telephone=serializers.RegexField(r"^[0-9 +\-]{0,30}$", required=False, allow_blank=True, default="")


class FactureEntreeSerializer(StrictSerializerMixin, serializers.Serializer):
    client=ClientEntreeSerializer(required=False, default=dict)
    lignes=LigneEntreeSerializer(many=True, allow_empty=False, max_length=50)
    def validate_lignes(self, value):
        if len({ligne["produit"] for ligne in value}) != len(value): raise serializers.ValidationError("Un produit ne peut apparaître qu’une seule fois.")
        return value


class AnnulationSerializer(StrictSerializerMixin, serializers.Serializer):
    raison=serializers.CharField(max_length=120, trim_whitespace=True)


class FactureListeSerializer(serializers.ModelSerializer):
    date_iso=serializers.DateTimeField(source="emise_le")
    class Meta: model=Facture; fields=["id", "numero", "date_iso", "total", "statut"]


class FactureDetailSerializer(serializers.ModelSerializer):
    date_iso=serializers.DateTimeField(source="emise_le")
    client=serializers.SerializerMethodField(); serveur=serializers.CharField(source="emise_par.nom_public", read_only=True)
    lignes=serializers.SerializerMethodField(); annulation=serializers.SerializerMethodField()
    class Meta: model=Facture; fields=["id", "numero", "date_iso", "statut", "client", "serveur", "lignes", "total", "annulation"]
    def get_client(self, obj): return {"nom": obj.client_nom, "telephone": obj.client_telephone}
    def get_lignes(self, obj): return [{"nom": x.nom, "quantite": x.quantite, "prix": x.prix_unitaire} for x in obj.lignes.all()]
    def get_annulation(self, obj): return None if obj.statut == Facture.Statut.PAYEE else {"raison": obj.annulation_raison, "date_iso": obj.annulee_le.isoformat()}
