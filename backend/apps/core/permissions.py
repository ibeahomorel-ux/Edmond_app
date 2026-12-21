from rest_framework.permissions import BasePermission


class EstGerantOuAdmin(BasePermission):
    message = "Action réservée au gérant."

    def has_permission(self, request, view):
        return getattr(view, "role", None) in {"gerant", "admin"}
