from django.contrib.sessions.models import Session
from django.db import transaction
from django.utils import timezone
from apps.core.exceptions import ErreurMetier
from apps.espaces.models import Espace
from .models import AccesEspace, SessionUtilisateur, Utilisateur


def revoquer_sessions_utilisateur(utilisateur):
    """Supprime toutes les sessions Django actives d'un utilisateur (effet immédiat)."""
    keys = list(
        SessionUtilisateur.objects.filter(utilisateur=utilisateur).values_list(
            "session_id", flat=True
        )
    )
    if keys:
        Session.objects.filter(session_key__in=keys).delete()


def enregistrer_session(request, utilisateur, role, espace=None):
    """Enregistre la session Django courante pour la supervision et la révocation admin."""
    if not request.session.session_key:
        request.session.create()
    session_obj = Session.objects.get(session_key=request.session.session_key)
    now = timezone.now()
    SessionUtilisateur.objects.update_or_create(
        session=session_obj,
        defaults={
            "utilisateur": utilisateur,
            "espace": espace,
            "role": role,
            "debut": now,
            "derniere_activite": now,
            "adresse_ip": request.META.get("REMOTE_ADDR"),
        },
    )


def _compter_admins_actifs():
    ids_role_admin = set(
        AccesEspace.objects.filter(
            actif=True, role=AccesEspace.Role.ADMIN, utilisateur__is_active=True
        ).values_list("utilisateur_id", flat=True)
    )
    ids_super = set(
        Utilisateur.objects.filter(is_active=True, is_superuser=True).values_list(
            "id", flat=True
        )
    )
    return len(ids_role_admin | ids_super)


def _appliquer_acces(utilisateur, role, slugs, peut_annuler):
    utilisateur.acces.all().delete()
    if role == AccesEspace.Role.ADMIN:
        espaces = list(Espace.objects.filter(slug__in=slugs, actif=True)) if slugs else list(Espace.objects.filter(actif=True))
        AccesEspace.objects.bulk_create(
            [
                AccesEspace(
                    utilisateur=utilisateur,
                    espace=e,
                    role=AccesEspace.Role.ADMIN,
                    peut_annuler_factures=True,
                    actif=True,
                )
                for e in espaces
            ]
        )
    elif role == AccesEspace.Role.DIRECTEUR:
        sales_slugs = [s for s in (slugs or []) if s != "direction"]
        espaces = (
            list(Espace.objects.filter(slug__in=sales_slugs, actif=True))
            if sales_slugs
            else list(Espace.objects.filter(actif=True))
        )
        if not espaces:
            espaces = list(Espace.objects.filter(actif=True))
        AccesEspace.objects.bulk_create(
            [
                AccesEspace(
                    utilisateur=utilisateur,
                    espace=e,
                    role=AccesEspace.Role.DIRECTEUR,
                    peut_annuler_factures=False,
                    actif=True,
                )
                for e in espaces
            ]
        )
    else:
        espaces = list(Espace.objects.filter(slug__in=slugs, actif=True))
        autorise_annul = True if role == AccesEspace.Role.GERANT else bool(peut_annuler)
        AccesEspace.objects.bulk_create(
            [
                AccesEspace(
                    utilisateur=utilisateur,
                    espace=e,
                    role=role,
                    peut_annuler_factures=autorise_annul,
                    actif=True,
                )
                for e in espaces
            ]
        )


@transaction.atomic
def creer_utilisateur_admin(donnees):
    identifiant = donnees["identifiant"]
    if Utilisateur.objects.filter(username__iexact=identifiant).exists():
        raise ErreurMetier("Cet identifiant est déjà utilisé.", 409)
    user = Utilisateur(
        username=identifiant,
        nom_affiche=donnees["nom"],
        is_active=donnees.get("actif", True),
    )
    user.set_password(donnees["mot_de_passe"])
    user.save()
    _appliquer_acces(
        user,
        donnees["role"],
        donnees.get("espaces", []),
        donnees.get("peut_annuler_factures", False),
    )
    return Utilisateur.objects.prefetch_related("acces__espace").get(pk=user.pk)


@transaction.atomic
def modifier_utilisateur_admin(utilisateur, donnees, acteur):
    role_actuel_admin = utilisateur.is_superuser or utilisateur.acces.filter(
        actif=True, role=AccesEspace.Role.ADMIN
    ).exists()
    nouveau_role = donnees.get("role")
    if nouveau_role is None:
        nouveau_role = AccesEspace.Role.ADMIN if role_actuel_admin else (
            utilisateur.acces.filter(actif=True).values_list("role", flat=True).first()
            or AccesEspace.Role.CAISSIER
        )
    nouvel_actif = donnees.get("actif", utilisateur.is_active)

    if utilisateur.pk == acteur.pk and not nouvel_actif:
        raise ErreurMetier("Vous ne pouvez pas désactiver votre propre compte.", 409)

    perte_admin = role_actuel_admin and (not nouvel_actif or nouveau_role != AccesEspace.Role.ADMIN)
    if perte_admin and utilisateur.is_active and _compter_admins_actifs() < 2:
        raise ErreurMetier("Il doit rester au moins un administrateur actif.", 409)

    if "nom" in donnees:
        utilisateur.nom_affiche = donnees["nom"]
    if "actif" in donnees:
        utilisateur.is_active = nouvel_actif
    mot_de_passe_change = bool(donnees.get("mot_de_passe"))
    if mot_de_passe_change:
        utilisateur.set_password(donnees["mot_de_passe"])
    utilisateur.save()

    if "role" in donnees or "espaces" in donnees or "peut_annuler_factures" in donnees:
        slugs = donnees.get("espaces")
        if slugs is None:
            slugs = list(utilisateur.acces.filter(actif=True).values_list("espace__slug", flat=True))
        peut_annuler = donnees.get("peut_annuler_factures")
        if peut_annuler is None:
            peut_annuler = utilisateur.acces.filter(actif=True, peut_annuler_factures=True).exists()
        _appliquer_acces(utilisateur, nouveau_role, slugs, peut_annuler)

    if not utilisateur.is_active or mot_de_passe_change:
        revoquer_sessions_utilisateur(utilisateur)

    return Utilisateur.objects.prefetch_related("acces__espace").get(pk=utilisateur.pk)
