from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import ProtectedError
from django.utils import timezone
from apps.core.models import HorodatageMixin


class SequenceFacture(models.Model):
    annee = models.PositiveSmallIntegerField(primary_key=True)
    dernier_numero = models.PositiveIntegerField(default=0)


class Facture(HorodatageMixin):
    class Statut(models.TextChoices): PAYEE="payee", "Payée"; ANNULEE="annulee", "Annulée"
    espace=models.ForeignKey("espaces.Espace", on_delete=models.PROTECT, related_name="factures")
    numero=models.CharField(max_length=20, unique=True); emise_le=models.DateTimeField(default=timezone.now, editable=False)
    emise_par=models.ForeignKey("comptes.Utilisateur", on_delete=models.PROTECT, related_name="factures_emises")
    client_nom=models.CharField(max_length=80, blank=True); client_telephone=models.CharField(max_length=30, blank=True)
    total=models.PositiveIntegerField(); statut=models.CharField(max_length=10, choices=Statut.choices, default=Statut.PAYEE)
    annulee_le=models.DateTimeField(null=True, blank=True); annulee_par=models.ForeignKey("comptes.Utilisateur", null=True, blank=True, on_delete=models.PROTECT, related_name="factures_annulees")
    annulation_raison=models.CharField(max_length=120, blank=True)
    class Meta:
        ordering=["-emise_le", "-id"]
        indexes=[models.Index(fields=["espace", "-emise_le"]), models.Index(fields=["espace", "statut", "emise_le"])]
        constraints=[models.CheckConstraint(condition=(models.Q(statut="payee", annulee_le__isnull=True, annulee_par__isnull=True, annulation_raison="") | (models.Q(statut="annulee", annulee_le__isnull=False, annulee_par__isnull=False) & ~models.Q(annulation_raison=""))), name="facture_annulation_coherente")]
    def save(self, *args, **kwargs):
        if self.pk and not kwargs.pop("_annulation", False): raise ValidationError("Une facture émise ne peut pas être modifiée.")
        super().save(*args, **kwargs)
    def delete(self, *args, **kwargs): raise ProtectedError("Une facture ne peut pas être supprimée.", {self})


class LigneFacture(models.Model):
    facture=models.ForeignKey(Facture, on_delete=models.CASCADE, related_name="lignes")
    produit=models.ForeignKey("catalogue.Produit", on_delete=models.PROTECT, related_name="+")
    nom=models.CharField(max_length=80); prix_unitaire=models.PositiveIntegerField(); quantite=models.PositiveSmallIntegerField(); total_ligne=models.PositiveIntegerField()
    class Meta:
        ordering=["id"]
        constraints=[models.CheckConstraint(condition=models.Q(quantite__gte=1, quantite__lte=99), name="ligne_quantite_valide"), models.UniqueConstraint(fields=["facture", "produit"], name="ligne_produit_unique_par_facture")]


class CleIdempotence(models.Model):
    utilisateur=models.ForeignKey("comptes.Utilisateur", on_delete=models.CASCADE); cle=models.UUIDField(); facture=models.ForeignKey(Facture, on_delete=models.CASCADE); cree_le=models.DateTimeField(auto_now_add=True)
    class Meta: constraints=[models.UniqueConstraint(fields=["utilisateur", "cle"], name="idempotence_unique")]
