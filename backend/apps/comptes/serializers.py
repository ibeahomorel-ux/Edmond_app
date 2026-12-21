from rest_framework import serializers
from apps.core.serializers import StrictSerializerMixin


class ConnexionSerializer(StrictSerializerMixin, serializers.Serializer):
    espace=serializers.SlugField(max_length=40)
    identifiant=serializers.CharField(max_length=150)
    mot_de_passe=serializers.CharField(max_length=128, trim_whitespace=False)
    def validate(self, value):
        if not value.get("identifiant") or not value.get("mot_de_passe"): raise serializers.ValidationError("Saisissez votre identifiant et votre mot de passe.")
        return value
