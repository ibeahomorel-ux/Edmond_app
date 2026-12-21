from django.db import models
from apps.core.models import HorodatageMixin


class Etablissement(HorodatageMixin):
    nom = models.CharField(max_length=80)
    slogan = models.CharField(max_length=120, blank=True)
    adresse = models.CharField(max_length=160, blank=True)
    ville = models.CharField(max_length=60)
    telephone = models.CharField(max_length=30, blank=True)
    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
