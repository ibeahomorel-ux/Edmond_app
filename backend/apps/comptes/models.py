from django.contrib.auth.models import AbstractUser
from django.db import models
from apps.core.models import HorodatageMixin


class Utilisateur(AbstractUser):
    nom_affiche = models.CharField(max_length=60, blank=True)
    @property
    def nom_public(self): return self.nom_affiche or self.get_username()


class AccesEspace(HorodatageMixin):
    class Role(models.TextChoices):
        CAISSIER = "caissier", "Caissier"
        GERANT = "gerant", "Gérant"
        ADMIN = "admin", "Administrateur"
    utilisateur = models.ForeignKey("comptes.Utilisateur", on_delete=models.CASCADE, related_name="acces")
    espace = models.ForeignKey("espaces.Espace", on_delete=models.CASCADE, related_name="acces")
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.CAISSIER)
    actif = models.BooleanField(default=True)
    class Meta:
        constraints = [models.UniqueConstraint(fields=["utilisateur", "espace"], name="acces_unique_par_espace")]
        indexes = [models.Index(fields=["utilisateur", "actif"])]
