from rest_framework import serializers
from .models import Etablissement


class EtablissementSerializer(serializers.ModelSerializer):
    class Meta:
        model = Etablissement
        fields = ["nom", "slogan", "adresse", "ville", "telephone"]
