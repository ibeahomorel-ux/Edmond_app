from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone
from apps.core.models import HorodatageMixin


class Utilisateur(AbstractUser):
    nom_affiche = models.CharField("nom affiché", max_length=60, blank=True)

    @property
    def nom_public(self):
        return self.nom_affiche or self.get_username()


class AccesEspace(HorodatageMixin):
    class Role(models.TextChoices):
        CAISSIER = "caissier", "Caissier"
        GERANT = "gerant", "Gérant"
        DIRECTEUR = "directeur", "Directeur"
        ADMIN = "admin", "Administrateur"

    utilisateur = models.ForeignKey(
        "comptes.Utilisateur", on_delete=models.CASCADE, related_name="acces"
    )
    espace = models.ForeignKey(
        "espaces.Espace", on_delete=models.CASCADE, related_name="acces"
    )
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.CAISSIER)
    peut_annuler_factures = models.BooleanField(
        "peut annuler les factures", default=False
    )
    actif = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["utilisateur", "espace"], name="acces_unique_par_espace"
            )
        ]
        indexes = [models.Index(fields=["utilisateur", "actif"])]

    @property
    def autorise_annulation(self):
        return self.role in {self.Role.GERANT, self.Role.ADMIN} or self.peut_annuler_factures


class SessionUtilisateur(models.Model):
    """Métadonnées d’une session Django active pour la supervision et la révocation admin."""

    session = models.OneToOneField(
        "sessions.Session", on_delete=models.CASCADE, related_name="suivi_espace_pro"
    )
    utilisateur = models.ForeignKey(
        "comptes.Utilisateur", on_delete=models.CASCADE, related_name="sessions_suivies"
    )
    espace = models.ForeignKey(
        "espaces.Espace",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="sessions_suivies",
    )
    role = models.CharField(max_length=10, choices=AccesEspace.Role.choices)
    debut = models.DateTimeField(default=timezone.now, editable=False)
    derniere_activite = models.DateTimeField(default=timezone.now, db_index=True)
    adresse_ip = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ["-derniere_activite"]
        indexes = [models.Index(fields=["utilisateur", "-derniere_activite"])]
