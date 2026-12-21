from django.core.exceptions import ValidationError
from django.db import models
from apps.core.models import HorodatageMixin


class Categorie(HorodatageMixin):
    espace = models.ForeignKey("espaces.Espace", on_delete=models.CASCADE, related_name="categories")
    nom = models.CharField(max_length=40)
    ordre = models.PositiveSmallIntegerField(default=0)
    class Meta:
        ordering = ["ordre", "nom"]
        constraints = [models.UniqueConstraint(fields=["espace", "nom"], name="categorie_unique_par_espace")]


class Produit(HorodatageMixin):
    espace = models.ForeignKey("espaces.Espace", on_delete=models.PROTECT, related_name="produits")
    categorie = models.ForeignKey("catalogue.Categorie", on_delete=models.PROTECT, related_name="produits")
    nom = models.CharField(max_length=80)
    prix = models.PositiveIntegerField()
    actif = models.BooleanField(default=True)
    ordre = models.PositiveSmallIntegerField(default=0)
    class Meta:
        ordering = ["ordre", "nom"]
        constraints = [models.UniqueConstraint(fields=["espace", "nom"], name="produit_nom_unique_par_espace"), models.CheckConstraint(condition=models.Q(prix__gt=0), name="produit_prix_positif")]
        indexes = [models.Index(fields=["espace", "actif", "categorie"])]
    def clean(self):
        if self.categorie_id and self.espace_id and self.categorie.espace_id != self.espace_id:
            raise ValidationError({"categorie": "La catégorie doit appartenir au même espace."})
