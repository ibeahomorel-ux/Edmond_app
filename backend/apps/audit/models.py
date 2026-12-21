from django.db import models


class JournalAudit(models.Model):
    class Action(models.TextChoices):
        CONNEXION_OK="connexion_ok", "Connexion réussie"; CONNEXION_ECHEC="connexion_echec", "Connexion échouée"; DECONNEXION="deconnexion", "Déconnexion"; FACTURE_CREEE="facture_creee", "Facture créée"; FACTURE_ANNULEE="facture_annulee", "Facture annulée"; PRIX_MODIFIE="prix_modifie", "Prix modifié"; ACCES_REFUSE="acces_refuse", "Accès refusé"
    date=models.DateTimeField(auto_now_add=True, db_index=True)
    acteur=models.ForeignKey("comptes.Utilisateur", null=True, blank=True, on_delete=models.SET_NULL)
    identifiant_saisi=models.CharField(max_length=150, blank=True)
    espace=models.ForeignKey("espaces.Espace", null=True, blank=True, on_delete=models.SET_NULL)
    action=models.CharField(max_length=20, choices=Action.choices)
    objet_type=models.CharField(max_length=40, blank=True); objet_id=models.CharField(max_length=40, blank=True)
    details=models.JSONField(default=dict, blank=True); adresse_ip=models.GenericIPAddressField(null=True, blank=True)
    class Meta:
        ordering=["-date"]; indexes=[models.Index(fields=["action", "-date"])]
    def save(self, *args, **kwargs):
        if self.pk: raise RuntimeError("Le journal d’audit est non modifiable.")
        return super().save(*args, **kwargs)
    def delete(self, *args, **kwargs): raise RuntimeError("Le journal d’audit est non supprimable.")
