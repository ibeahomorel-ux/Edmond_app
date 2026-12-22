from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin
from .models import Produit


class ProduitCatalogueSerializer(serializers.ModelSerializer):
    categorie = serializers.CharField(source="categorie.nom", read_only=True)

    class Meta:
        model = Produit
        fields = ["id", "nom", "prix", "categorie"]


class CategorieChambreLectureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    prix_nuit = serializers.IntegerField()
    nb_chambres = serializers.IntegerField()


class CategorieChambreEcritureSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(max_length=40, trim_whitespace=True)
    prix_nuit = serializers.IntegerField(min_value=1, max_value=100_000_000)

    def validate_nom(self, value):
        v = value.strip()
        if not v:
            raise serializers.ValidationError("Le nom de la catégorie est obligatoire.")
        return v


class ChambreLectureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    numero = serializers.CharField()
    categorie = serializers.DictField()
    prix_nuit = serializers.IntegerField()
    disponible = serializers.BooleanField()


class ChambreEcritureSerializer(StrictSerializerMixin, serializers.Serializer):
    numero = serializers.CharField(max_length=30, trim_whitespace=True)
    categorie = serializers.IntegerField(min_value=1)
    disponible = serializers.BooleanField(required=False, default=True)

    def validate_numero(self, value):
        v = value.strip()
        if not v:
            raise serializers.ValidationError("Le numéro de la chambre est obligatoire.")
        return v


class CategorieProduitLectureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    nb_produits = serializers.IntegerField()


class CategorieProduitEcritureSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(max_length=40, trim_whitespace=True)

    def validate_nom(self, value):
        v = value.strip()
        if not v:
            raise serializers.ValidationError("Le nom de la catégorie est obligatoire.")
        return v


class ProduitAdminLectureSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    categorie = serializers.DictField()
    prix = serializers.IntegerField()
    espaces = serializers.ListField(child=serializers.CharField())
    actif = serializers.BooleanField()


class ProduitAdminEcritureSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(max_length=80, trim_whitespace=True)
    categorie = serializers.IntegerField(min_value=1)
    prix = serializers.IntegerField(min_value=1, max_value=100_000_000)
    espaces = serializers.ListField(
        child=serializers.SlugField(max_length=40), allow_empty=False
    )
    actif = serializers.BooleanField(required=False, default=True)

    def validate_nom(self, value):
        v = value.strip()
        if not v:
            raise serializers.ValidationError("Le nom du produit est obligatoire.")
        return v

    def validate_espaces(self, value):
        unique = list(dict.fromkeys(value))
        if not unique:
            raise serializers.ValidationError("Choisissez au moins un espace de vente.")
        return unique
