from rest_framework import serializers
from rest_framework.settings import api_settings


class StrictSerializerMixin:
    """Rejette tout champ inconnu pour prévenir les failles de mass assignment."""

    def to_internal_value(self, data):
        if not isinstance(data, dict):
            raise serializers.ValidationError(
                {api_settings.NON_FIELD_ERRORS_KEY: ["Format JSON invalide."]}
            )
        unknown = set(data) - set(self.fields)
        if unknown:
            raise serializers.ValidationError(
                {
                    api_settings.NON_FIELD_ERRORS_KEY: [
                        "Champs non autorisés : " + ", ".join(sorted(unknown))
                    ]
                }
            )
        return super().to_internal_value(data)
