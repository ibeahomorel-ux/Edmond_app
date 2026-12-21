from rest_framework import serializers


class StrictSerializerMixin:
    def to_internal_value(self, data):
        unknown = set(data) - set(self.fields)
        if unknown:
            raise serializers.ValidationError("Champs non autorisés : " + ", ".join(sorted(unknown)))
        return super().to_internal_value(data)
