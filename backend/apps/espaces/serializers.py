from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers
from .models import Espace


class EspaceSerializer(serializers.ModelSerializer):
    categories = serializers.SerializerMethodField()

    class Meta:
        model = Espace
        fields = [
            "slug",
            "nom",
            "nom_court",
            "titre",
            "icone",
            "type",
            "description",
            "categories",
        ]

    @extend_schema_field(serializers.ListField(child=serializers.CharField()))
    def get_categories(self, obj):
        return [c.nom for c in obj.categories.all()]
