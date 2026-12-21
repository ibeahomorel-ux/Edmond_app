# 02 — Modèles de données

Conventions : noms de classes et de champs en français (`snake_case`), `verbose_name` en français, `Meta.ordering` explicite,
clés primaires `BigAutoField`, montants en `PositiveIntegerField` (FCFA), toutes les dates en `DateTimeField` avec fuseau.
Chaque modèle métier hérite de `HorodatageMixin` (`cree_le`, `modifie_le`) défini dans `apps/core/models.py`.

## 1. Relations (vue d’ensemble)
```
Etablissement (1 seul)
Espace ──< Categorie ──< Produit
   │                        │
   │                        └──(PROTECT)──< LigneFacture >──(CASCADE)── Facture >──(PROTECT)── Espace
Utilisateur ──< AccesEspace >── Espace
Utilisateur ──< Facture (emise_par, annulee_par)
Facture ──── SequenceFacture (numérotation par année)
JournalAudit (acteur → Utilisateur, espace → Espace) : append-only
CleIdempotence (utilisateur, cle) → Facture
```

## 2. Application `core`
```python
# apps/core/models.py
from django.db import models

class HorodatageMixin(models.Model):
    cree_le = models.DateTimeField("créé le", auto_now_add=True)
    modifie_le = models.DateTimeField("modifié le", auto_now=True)

    class Meta:
        abstract = True
```

## 3. Application `comptes`
```python
# apps/comptes/models.py
from django.contrib.auth.models import AbstractUser
from django.db import models
from apps.core.models import HorodatageMixin

class Utilisateur(AbstractUser):
    """Employé. L’identifiant de connexion est `username`. L’e-mail est facultatif."""
    nom_affiche = models.CharField("nom affiché", max_length=60, blank=True)   # ex. « Christian M. », imprimé comme « serveur »

    def __str__(self):
        return self.nom_affiche or self.get_username()

    @property
    def nom_public(self):
        return self.nom_affiche or self.get_username()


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
```
Settings : `AUTH_USER_MODEL = "comptes.Utilisateur"` (à définir **avant** la première migration).
Le rôle est **par espace** (un gérant de la terrasse peut être caissier à la réception).

## 4. Application `etablissement`
```python
class Etablissement(HorodatageMixin):
    """Singleton : une seule ligne (imposée par `save()` et par l’admin)."""
    nom = models.CharField(max_length=80)
    slogan = models.CharField(max_length=120, blank=True)
    adresse = models.CharField(max_length=160, blank=True)
    ville = models.CharField(max_length=60)
    telephone = models.CharField(max_length=30, blank=True)

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
```
Pas de suppression possible (`has_delete_permission = False` dans l’admin).

## 5. Application `espaces`
```python
class Espace(HorodatageMixin):
    class Type(models.TextChoices):
        CHAMBRES = "chambres", "Chambres (nom + téléphone du client obligatoires)"
        PRODUITS = "produits", "Produits"

    slug = models.SlugField(max_length=40, unique=True)              # « reception », « lounge-bar », « terrasse »
    nom = models.CharField(max_length=40)                              # « Réception »
    nom_court = models.CharField(max_length=40, blank=True)            # « réception » (en minuscules dans les titres)
    titre = models.CharField(max_length=60, blank=True)                # « Espace réception »
    description = models.CharField(max_length=160, blank=True)
    icone = models.CharField(max_length=20, blank=True)                # reception | lounge | terrasse | autre = icône générique
    type = models.CharField(max_length=10, choices=Type.choices)
    ordre = models.PositiveSmallIntegerField(default=0)
    actif = models.BooleanField(default=True)

    class Meta:
        ordering = ["ordre", "nom"]
```

## 6. Application `catalogue`
```python
class Categorie(HorodatageMixin):
    espace = models.ForeignKey("espaces.Espace", on_delete=models.CASCADE, related_name="categories")
    nom = models.CharField(max_length=40)                              # « Boissons », « Standard »…
    ordre = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["ordre", "nom"]
        constraints = [models.UniqueConstraint(fields=["espace", "nom"], name="categorie_unique_par_espace")]


class Produit(HorodatageMixin):
    """Produit vendable OU chambre (selon `espace.type`)."""
    espace = models.ForeignKey("espaces.Espace", on_delete=models.PROTECT, related_name="produits")
    categorie = models.ForeignKey("catalogue.Categorie", on_delete=models.PROTECT, related_name="produits")
    nom = models.CharField(max_length=80)                              # « Cocktail Maison », « Standard 101 »
    prix = models.PositiveIntegerField("prix (FCFA)")
    actif = models.BooleanField(default=True)                          # on désactive, on ne supprime jamais un produit déjà vendu
    ordre = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["ordre", "nom"]
        constraints = [
            models.UniqueConstraint(fields=["espace", "nom"], name="produit_nom_unique_par_espace"),
            models.CheckConstraint(check=models.Q(prix__gt=0), name="produit_prix_positif"),
        ]
        indexes = [models.Index(fields=["espace", "actif", "categorie"])]

    def clean(self):   # la catégorie doit appartenir au même espace
        from django.core.exceptions import ValidationError
        if self.categorie_id and self.espace_id and self.categorie.espace_id != self.espace_id:
            raise ValidationError({"categorie": "La catégorie doit appartenir au même espace."})
```
Tout changement de prix est écrit dans `JournalAudit` (ancienne et nouvelle valeur).

## 7. Application `facturation`
```python
class SequenceFacture(models.Model):
    """Compteur de numéros par année. Toujours lu avec select_for_update() dans une transaction."""
    annee = models.PositiveSmallIntegerField(primary_key=True)
    dernier_numero = models.PositiveIntegerField(default=0)


class Facture(HorodatageMixin):
    class Statut(models.TextChoices):
        PAYEE = "payee", "Payée"
        ANNULEE = "annulee", "Annulée"

    espace = models.ForeignKey("espaces.Espace", on_delete=models.PROTECT, related_name="factures")
    numero = models.CharField(max_length=20, unique=True)               # « FAC-2026-0483 »
    emise_le = models.DateTimeField(default=timezone.now, editable=False)
    emise_par = models.ForeignKey("comptes.Utilisateur", on_delete=models.PROTECT, related_name="factures_emises")
    client_nom = models.CharField(max_length=80, blank=True)
    client_telephone = models.CharField(max_length=30, blank=True)
    total = models.PositiveIntegerField("total (FCFA)")                  # figé à la création, calculé par le serveur
    statut = models.CharField(max_length=10, choices=Statut.choices, default=Statut.PAYEE)
    annulee_le = models.DateTimeField(null=True, blank=True)
    annulee_par = models.ForeignKey("comptes.Utilisateur", null=True, blank=True, on_delete=models.PROTECT, related_name="factures_annulees")
    annulation_raison = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = ["-emise_le", "-id"]
        indexes = [
            models.Index(fields=["espace", "-emise_le"]),
            models.Index(fields=["espace", "statut", "emise_le"]),    # tableau de bord
        ]
        constraints = [
            models.CheckConstraint(
                name="facture_annulation_coherente",
                check=(models.Q(statut="payee", annulee_le__isnull=True, annulee_par__isnull=True, annulation_raison="")
                       | models.Q(statut="annulee", annulee_le__isnull=False, annulee_par__isnull=False) & ~models.Q(annulation_raison="")),
            ),
        ]

    def save(self, *args, **kwargs):          # immuabilité : seule l’annulation peut modifier une facture existante
        if self.pk and not kwargs.pop("_annulation", False):
            raise ValidationError("Une facture émise ne peut pas être modifiée.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ProtectedError("Une facture ne peut pas être supprimée.", {self})


class LigneFacture(models.Model):
    facture = models.ForeignKey("facturation.Facture", on_delete=models.CASCADE, related_name="lignes")
    produit = models.ForeignKey("catalogue.Produit", on_delete=models.PROTECT, related_name="+")
    nom = models.CharField(max_length=80)                                # copie du nom au moment de la vente
    prix_unitaire = models.PositiveIntegerField()                        # copie du prix au moment de la vente
    quantite = models.PositiveSmallIntegerField()
    total_ligne = models.PositiveIntegerField()                          # prix_unitaire × quantite

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(check=models.Q(quantite__gte=1, quantite__lte=99), name="ligne_quantite_valide"),
            models.UniqueConstraint(fields=["facture", "produit"], name="ligne_produit_unique_par_facture"),
        ]


class CleIdempotence(models.Model):
    """Empêche la double création lors d’un double clic ou d’un rejeu réseau (en-tête Idempotency-Key)."""
    utilisateur = models.ForeignKey("comptes.Utilisateur", on_delete=models.CASCADE)
    cle = models.UUIDField()
    facture = models.ForeignKey("facturation.Facture", on_delete=models.CASCADE)
    cree_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["utilisateur", "cle"], name="idempotence_unique")]
```
Imports nécessaires dans ce fichier : `from django.utils import timezone`, `from django.core.exceptions import ValidationError`, `from django.db.models import ProtectedError`.
Purge des `CleIdempotence` de plus de 48 h par tâche planifiée.

## 8. Application `audit`
```python
class JournalAudit(models.Model):
    """Append-only : aucune modification ni suppression (ni dans l’admin, ni dans le code)."""
    class Action(models.TextChoices):
        CONNEXION_OK = "connexion_ok", "Connexion réussie"
        CONNEXION_ECHEC = "connexion_echec", "Connexion échouée"
        DECONNEXION = "deconnexion", "Déconnexion"
        FACTURE_CREEE = "facture_creee", "Facture créée"
        FACTURE_ANNULEE = "facture_annulee", "Facture annulée"
        PRIX_MODIFIE = "prix_modifie", "Prix modifié"
        ACCES_REFUSE = "acces_refuse", "Accès refusé"

    date = models.DateTimeField(auto_now_add=True, db_index=True)
    acteur = models.ForeignKey("comptes.Utilisateur", null=True, blank=True, on_delete=models.SET_NULL)
    identifiant_saisi = models.CharField(max_length=150, blank=True)      # utile pour les connexions échouées
    espace = models.ForeignKey("espaces.Espace", null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=20, choices=Action.choices)
    objet_type = models.CharField(max_length=40, blank=True)
    objet_id = models.CharField(max_length=40, blank=True)
    details = models.JSONField(default=dict, blank=True)                  # jamais de mot de passe, de jeton ni de téléphone complet
    adresse_ip = models.GenericIPAddressField(null=True, blank=True)

    class Meta:
        ordering = ["-date"]
        indexes = [models.Index(fields=["action", "-date"])]
```

## 9. Données initiales (fixtures / commande `charger_donnees_demo`)
Reprendre exactement les catalogues du front (`src/services/demo/demoData.js`) : 24 chambres (Standard 101-110 à 25 000 ; Confort 201-206 à 35 000 ;
Suite 301-304 à 60 000 ; VIP 401-404 à 90 000), 24 produits répartis en Boissons / Plats / Desserts / Autres, avec exclusion des « Plats » pour le lounge-bar.
Commande `python manage.py charger_donnees_demo` réservée au développement (refuse de s’exécuter si `DEBUG=False`).
