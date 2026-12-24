from django.db import models
from apps.core.models import HorodatageMixin


class Espace(HorodatageMixin):
    class Type(models.TextChoices):
        CHAMBRES = "chambres", "Chambres"
        PRODUITS = "produits", "Produits"
        DIRECTION = "direction", "Direction"
    slug = models.SlugField(max_length=40, unique=True)
    nom = models.CharField(max_length=40)
    nom_court = models.CharField(max_length=40, blank=True)
    titre = models.CharField(max_length=60, blank=True)
    description = models.CharField(max_length=160, blank=True)
    icone = models.CharField(max_length=20, blank=True)
    type = models.CharField(max_length=10, choices=Type.choices)
    ordre = models.PositiveSmallIntegerField(default=0)
    actif = models.BooleanField(default=True)
    class Meta: ordering = ["ordre", "nom"]
