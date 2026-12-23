from rest_framework.permissions import BasePermission


def est_admin(user):
    """Vrai si l'utilisateur est actif et superutilisateur ou dispose d'un rôle admin actif."""
    if not user or not user.is_authenticated or not user.is_active:
        return False
    if user.is_superuser:
        return True
    from apps.comptes.models import AccesEspace

    return AccesEspace.objects.filter(
        utilisateur=user, actif=True, role=AccesEspace.Role.ADMIN
    ).exists()


def est_directeur_ou_admin(user):
    """Vrai si l'utilisateur est actif et superutilisateur, directeur ou administrateur."""
    if not user or not user.is_authenticated or not user.is_active:
        return False
    if user.is_superuser:
        return True
    from apps.comptes.models import AccesEspace

    return AccesEspace.objects.filter(
        utilisateur=user,
        actif=True,
        role__in=[AccesEspace.Role.DIRECTEUR, AccesEspace.Role.ADMIN],
    ).exists()


class EstAdministrateur(BasePermission):
    message = "Action réservée à l’administrateur."

    def has_permission(self, request, view):
        return est_admin(request.user)


class EstDirecteurOuAdmin(BasePermission):
    message = "Action réservée au directeur ou à l’administrateur."

    def has_permission(self, request, view):
        return est_directeur_ou_admin(request.user)


class AccesEspacePermission(BasePermission):
    """Vérifie que l'utilisateur connecté possède un accès actif à l'espace demandé (`slug`)."""

    message = "Vous n’avez pas accès à cet espace."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated or not request.user.is_active:
            return False
        slug = view.kwargs.get("slug")
        if not slug:
            return False
        from apps.comptes.models import AccesEspace

        acces = (
            AccesEspace.objects.select_related("espace")
            .filter(
                utilisateur=request.user,
                actif=True,
                espace__actif=True,
                espace__slug=slug,
            )
            .first()
        )
        if not acces:
            return False
        view.acces = acces
        view.espace = acces.espace
        view.role = acces.role
        return True


class EstGerantOuAdmin(BasePermission):
    message = "Action réservée au gérant."

    def has_permission(self, request, view):
        return getattr(view, "role", None) in {"gerant", "admin"}


class EstAutoriseAnnulation(BasePermission):
    """Autorise l'annulation pour gérant/admin ou caissier disposant de `peut_annuler_factures`."""

    message = "Vous n’avez pas l’autorisation d’annuler des factures."

    def has_permission(self, request, view):
        acces = getattr(view, "acces", None)
        if not acces:
            return False
        return acces.autorise_annulation
