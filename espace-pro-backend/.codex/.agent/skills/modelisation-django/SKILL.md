---
name: modelisation-django
description: Modélisation Django du backend Espace Pro — création des modèles de docs/02-MODELES.md, contraintes, index, migrations sûres, requêtes optimisées, numérotation sans doublon, admin. À utiliser pour tout travail sur models.py, migrations, selectors ou admin.
---

# Modélisation Django

Source : `docs/02-MODELES.md` (champs, contraintes, index **exacts**). Ne pas improviser de champs sans mettre la doc à jour.

## 1. Règles
- `AUTH_USER_MODEL = "comptes.Utilisateur"` dès la **première** migration (impossible à changer ensuite sans douleur).
- Argent : `PositiveIntegerField` (FCFA). Jamais `FloatField`. Totaux **figés** sur la facture et les lignes (copie du nom et du prix).
- Relations : `on_delete=PROTECT` vers tout ce qui est référencé par une facture (produit, espace, utilisateur) ; `CASCADE` seulement pour les lignes d’une facture et les accès d’un utilisateur.
- Contraintes **en base** (`CheckConstraint`, `UniqueConstraint`) en plus de la validation applicative : la base est le dernier rempart.
- `Meta.ordering` explicite ; index calqués sur les filtres réels (`espace, -emise_le`, `espace, statut, emise_le`).
- Pas de logique réseau/IO dans `save()`. `save()` de `Facture` interdit la modification après création (sauf annulation).
- Textes `verbose_name` en français ; `__str__` utile dans l’admin.

## 2. Numérotation sans doublon ni trou
```python
from django.db import transaction
from django.utils import timezone

def prochain_numero():
    annee = timezone.localdate().year
    with transaction.atomic():
        seq, _ = SequenceFacture.objects.select_for_update().get_or_create(annee=annee)
        seq.dernier_numero += 1
        seq.save(update_fields=["dernier_numero"])
    return f"FAC-{annee}-{seq.dernier_numero:04d}"
```
À appeler **dans la même transaction** que la création de la facture (si la facture échoue, le numéro est annulé : pas de trou). Test de concurrence avec `ThreadPoolExecutor` + `transaction=True` (voir `tests-backend`).
Sous PostgreSQL uniquement : `select_for_update` n’a pas d’effet réel sous SQLite (le test de concurrence doit tourner sur PostgreSQL en CI).

## 3. Migrations sûres
- Une migration = un changement logique ; relire avec `python manage.py sqlmigrate app 000X`.
- Ajout d’un champ obligatoire sur table remplie : en 3 temps (nullable → remplissage → `NOT NULL`).
- Jamais de `RunPython` sans fonction inverse ; jamais de suppression de colonne/table sans plan validé par l’humain.
- Index sur grosses tables : `AddIndexConcurrently` (PostgreSQL).
- CI : `makemigrations --check --dry-run` (aucune migration manquante).
- Les données de référence (espaces, catégories) via la commande de démo en dev ; en production par l’admin.

## 4. Requêtes (selectors)
```python
def factures_visibles(espace, utilisateur, role, params):
    qs = Facture.objects.filter(espace=espace).select_related("emise_par", "annulee_par")
    q = (params.get("q") or "").lstrip("#").strip()
    if q:
        qs = qs.filter(numero__icontains=q)
    jour = params.get("date", "all")
    debut_aujourdhui = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
    if jour == "today":
        qs = qs.filter(emise_le__gte=debut_aujourdhui)
    elif jour == "yesterday":
        qs = qs.filter(emise_le__gte=debut_aujourdhui - timedelta(days=1), emise_le__lt=debut_aujourdhui)
    return qs
```
- Valider les paramètres (`date` ∈ {all, today, yesterday}, sinon 400 ; `q` ≤ 20 caractères).
- Agrégations (tableau de bord) : `.values(...).annotate(Sum, Count)` en base, `TruncDay(tzinfo=…)`.
- `exists()` plutôt que `count() > 0` ; `only()/values()` pour les listes lourdes ; jamais de requête dans une boucle.

## 5. Admin Django (back-office)
- `Etablissement` : pas d’ajout/suppression. `Espace`, `Categorie`, `Produit` : CRUD complet, `list_filter`, `search_fields`, produits **désactivés** plutôt que supprimés (`has_delete_permission` faux si déjà vendu).
- `Facture`, `LigneFacture`, `JournalAudit` : **lecture seule** (`has_add/change/delete_permission = False`). L’annulation se fait par l’API.
- Utilisateurs : création avec mot de passe haché (formulaire standard), affectation des `AccesEspace` en `inline`.
- Toute modification de `Produit.prix` dans l’admin écrit un `JournalAudit(prix_modifie)` (ancienne/nouvelle valeur) via `save_model`.

## 6. Données de démonstration
Commande `charger_donnees_demo` (idempotente, refuse si `not settings.DEBUG`) créant l’établissement, les 3 espaces, catégories, produits (voir `02-MODELES.md` §9), 3 utilisateurs (un par rôle) avec mots de passe **générés** et affichés une seule fois, et ~200 factures aléatoires pour tester la pagination et le tableau de bord.

## Checklist modèle
- [ ] Champs/contraintes/index conformes à `02-MODELES.md`
- [ ] PROTECT/CASCADE réfléchis · argent en entier · dates avec fuseau
- [ ] Migration relue (`sqlmigrate`), réversible, sans verrou long
- [ ] Admin cohérente (lecture seule pour factures/journal)
- [ ] Tests de contraintes (violation → `IntegrityError`) et d’immuabilité
