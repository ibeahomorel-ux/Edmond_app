from collections import defaultdict

from django.core.cache import cache
from django.db import transaction
from django.db.models import Count
from apps.audit.models import JournalAudit
from apps.audit.services import journaliser
from apps.core.exceptions import ErreurMetier
from apps.espaces.models import Espace
from .models import Categorie, Produit


def _invalider_caches_espaces(espaces):
    for espace in espaces:
        cache.delete(f"tableau-bord:{espace.pk}")


def _espace_chambres():
    espace = Espace.objects.filter(type=Espace.Type.CHAMBRES, actif=True).order_by("ordre", "id").first()
    if not espace:
        raise ErreurMetier("Aucun espace de chambres configuré.", 404)
    return espace


def _espaces_produits():
    return list(Espace.objects.filter(type=Espace.Type.PRODUITS, actif=True).order_by("ordre", "id"))


def _extraire_numero(produit):
    prefix = f"{produit.categorie.nom} "
    if produit.nom.startswith(prefix):
        return produit.nom[len(prefix):].strip()
    return produit.nom


def _prix_categorie_chambre(cat):
    if cat.prix_nuit is not None:
        return cat.prix_nuit
    premier = cat.produits.order_by("id").values_list("prix", flat=True).first()
    return premier or 0


def _serialiser_cat_chambre(cat, nb=None):
    return {
        "id": cat.id,
        "nom": cat.nom,
        "prix_nuit": _prix_categorie_chambre(cat),
        "nb_chambres": cat.produits.count() if nb is None else nb,
    }


def _serialiser_chambre(produit):
    prix = _prix_categorie_chambre(produit.categorie)
    return {
        "id": produit.id,
        "numero": _extraire_numero(produit),
        "categorie": {"id": produit.categorie_id, "nom": produit.categorie.nom},
        "prix_nuit": prix,
        "disponible": produit.actif,
    }


# ---------- Catégories de chambres ----------

def lister_categories_chambres():
    espace = _espace_chambres()
    cats = Categorie.objects.filter(espace=espace).annotate(nb=Count("produits")).order_by("ordre", "nom")
    return [_serialiser_cat_chambre(c, c.nb) for c in cats]


@transaction.atomic
def creer_categorie_chambre(donnees):
    espace = _espace_chambres()
    nom = donnees["nom"]
    if Categorie.objects.filter(espace=espace, nom__iexact=nom).exists():
        raise ErreurMetier("Ce nom de catégorie existe déjà.", 409)
    cat = Categorie.objects.create(espace=espace, nom=nom, prix_nuit=donnees["prix_nuit"])
    return _serialiser_cat_chambre(cat, 0)


@transaction.atomic
def modifier_categorie_chambre(pk, donnees, acteur, request=None):
    espace = _espace_chambres()
    cat = Categorie.objects.filter(espace=espace, pk=pk).first()
    if not cat:
        raise ErreurMetier("Catégorie introuvable.", 404)
    nom = donnees.get("nom", cat.nom)
    if Categorie.objects.filter(espace=espace, nom__iexact=nom).exclude(pk=cat.pk).exists():
        raise ErreurMetier("Ce nom de catégorie existe déjà.", 409)
    ancien_nom = cat.nom
    ancien_prix = _prix_categorie_chambre(cat)
    nouveau_prix = donnees.get("prix_nuit", ancien_prix)

    cat.nom = nom
    cat.prix_nuit = nouveau_prix
    cat.save(update_fields=["nom", "prix_nuit", "modifie_le"])

    chambres = list(Produit.objects.filter(categorie=cat))
    for chambre in chambres:
        changed = False
        if nom != ancien_nom and chambre.nom.startswith(f"{ancien_nom} "):
            chambre.nom = f"{nom} {chambre.nom[len(ancien_nom) + 1:].strip()}"
            changed = True
        if chambre.prix != nouveau_prix:
            chambre.prix = nouveau_prix
            changed = True
        if changed:
            chambre.save(update_fields=["nom", "prix", "modifie_le"])

    if nouveau_prix != ancien_prix:
        journaliser(
            JournalAudit.Action.PRIX_MODIFIE,
            acteur=acteur,
            espace=espace,
            objet=cat,
            details={"categorie": cat.nom, "ancien_prix": ancien_prix, "nouveau_prix": nouveau_prix},
            request=request,
        )
        _invalider_caches_espaces([espace])

    return _serialiser_cat_chambre(cat)


@transaction.atomic
def supprimer_categorie_chambre(pk):
    espace = _espace_chambres()
    cat = Categorie.objects.filter(espace=espace, pk=pk).first()
    if not cat:
        raise ErreurMetier("Catégorie introuvable.", 404)
    if cat.produits.exists():
        raise ErreurMetier("Impossible : des chambres utilisent cette catégorie.", 409)
    cat.delete()


# ---------- Chambres ----------

def lister_chambres():
    espace = _espace_chambres()
    qs = Produit.objects.filter(espace=espace).select_related("categorie").order_by("nom")
    return [_serialiser_chambre(p) for p in qs]


def _verifier_unicite_numero(espace, numero, exclude_pk=None):
    qs = Produit.objects.filter(espace=espace).select_related("categorie")
    if exclude_pk is not None:
        qs = qs.exclude(pk=exclude_pk)
    target = numero.lower()
    for existant in qs:
        if _extraire_numero(existant).lower() == target:
            raise ErreurMetier("Ce numéro de chambre existe déjà.", 409)


@transaction.atomic
def creer_chambre(donnees):
    espace = _espace_chambres()
    cat = Categorie.objects.filter(espace=espace, pk=donnees["categorie"]).first()
    if not cat:
        raise ErreurMetier("Catégorie de chambre inconnue.", 400)
    prix = _prix_categorie_chambre(cat)
    if prix <= 0:
        raise ErreurMetier("Définissez d’abord le prix par nuit de cette catégorie.", 400)
    numero = donnees["numero"]
    _verifier_unicite_numero(espace, numero)
    nom_produit = f"{cat.nom} {numero}"[:80]
    if Produit.objects.filter(espace=espace, nom__iexact=nom_produit).exists():
        raise ErreurMetier("Cette chambre existe déjà.", 409)
    chambre = Produit.objects.create(
        espace=espace,
        categorie=cat,
        nom=nom_produit,
        prix=prix,
        actif=donnees.get("disponible", True),
    )
    return _serialiser_chambre(chambre)


@transaction.atomic
def modifier_chambre(pk, donnees):
    espace = _espace_chambres()
    chambre = Produit.objects.select_related("categorie").filter(espace=espace, pk=pk).first()
    if not chambre:
        raise ErreurMetier("Chambre introuvable.", 404)
    cat = chambre.categorie
    if "categorie" in donnees:
        cat = Categorie.objects.filter(espace=espace, pk=donnees["categorie"]).first()
        if not cat:
            raise ErreurMetier("Catégorie de chambre inconnue.", 400)
    numero = donnees.get("numero", _extraire_numero(chambre))
    _verifier_unicite_numero(espace, numero, exclude_pk=chambre.pk)
    prix = _prix_categorie_chambre(cat)
    if prix <= 0:
        raise ErreurMetier("Définissez d’abord le prix par nuit de cette catégorie.", 400)

    chambre.categorie = cat
    chambre.nom = f"{cat.nom} {numero}"[:80]
    chambre.prix = prix
    if "disponible" in donnees:
        chambre.actif = donnees["disponible"]
    chambre.save(update_fields=["categorie", "nom", "prix", "actif", "modifie_le"])
    _invalider_caches_espaces([espace])
    return _serialiser_chambre(chambre)


# ---------- Catégories de produits (regroupées par nom sur les espaces produits) ----------

def _groupes_categories_produits():
    espaces = _espaces_produits()
    cats = list(Categorie.objects.filter(espace__in=espaces).order_by("id"))
    groupes = defaultdict(list)
    for cat in cats:
        groupes[cat.nom.lower()].append(cat)
    return espaces, groupes


def lister_categories_produits():
    espaces, groupes = _groupes_categories_produits()
    produits = Produit.objects.filter(espace__in=espaces).select_related("categorie")
    noms_par_cat = defaultdict(set)
    for p in produits:
        noms_par_cat[p.categorie.nom.lower()].add(p.nom.lower())

    resultat = []
    for key, liste in sorted(groupes.items(), key=lambda kv: kv[1][0].nom.lower()):
        canon = liste[0]
        resultat.append(
            {
                "id": canon.id,
                "nom": canon.nom,
                "nb_produits": len(noms_par_cat[key]),
            }
        )
    return resultat


def _trouver_groupe_cat_produit(pk):
    espaces, groupes = _groupes_categories_produits()
    cible = Categorie.objects.filter(espace__in=espaces, pk=pk).first()
    if not cible:
        raise ErreurMetier("Catégorie introuvable.", 404)
    return espaces, groupes[cible.nom.lower()], cible


@transaction.atomic
def creer_categorie_produit(donnees):
    espaces, groupes = _groupes_categories_produits()
    if not espaces:
        raise ErreurMetier("Aucun espace de produits configuré.", 404)
    nom = donnees["nom"]
    if nom.lower() in groupes:
        raise ErreurMetier("Ce nom de catégorie existe déjà.", 409)
    crees = [Categorie.objects.create(espace=e, nom=nom) for e in espaces]
    return {"id": crees[0].id, "nom": crees[0].nom, "nb_produits": 0}


@transaction.atomic
def modifier_categorie_produit(pk, donnees):
    espaces, membres, cible = _trouver_groupe_cat_produit(pk)
    nouveau_nom = donnees.get("nom", cible.nom)
    if nouveau_nom.lower() != cible.nom.lower():
        if Categorie.objects.filter(espace__in=espaces, nom__iexact=nouveau_nom).exclude(
            pk__in=[c.pk for c in membres]
        ).exists():
            raise ErreurMetier("Ce nom de catégorie existe déjà.", 409)
    for cat in membres:
        cat.nom = nouveau_nom
        cat.save(update_fields=["nom", "modifie_le"])
    nb = (
        Produit.objects.filter(espace__in=espaces, categorie__in=membres)
        .values_list("nom", flat=True)
    )
    nb_uniques = len({n.lower() for n in nb})
    return {"id": membres[0].id, "nom": nouveau_nom, "nb_produits": nb_uniques}


@transaction.atomic
def supprimer_categorie_produit(pk):
    _, membres, _ = _trouver_groupe_cat_produit(pk)
    if Produit.objects.filter(categorie__in=membres).exists():
        raise ErreurMetier("Impossible : des produits utilisent cette catégorie.", 409)
    Categorie.objects.filter(pk__in=[c.pk for c in membres]).delete()


# ---------- Produits (regroupés par nom sur les espaces produits) ----------

def _construire_repr_produit(rows, cat_canon_map):
    rows_sorted = sorted(rows, key=lambda r: r.id)
    canon = rows_sorted[0]
    actifs = [r for r in rows_sorted if r.actif]
    est_actif = len(actifs) > 0
    espaces_visibles = sorted({r.espace.slug for r in (actifs if est_actif else rows_sorted)})
    cat_key = canon.categorie.nom.lower()
    canon_cat = cat_canon_map.get(cat_key, canon.categorie)
    return {
        "id": canon.id,
        "nom": canon.nom,
        "categorie": {"id": canon_cat.id, "nom": canon_cat.nom},
        "prix": canon.prix,
        "espaces": espaces_visibles,
        "actif": est_actif,
    }


def _cat_canon_map(espaces):
    mapping = {}
    for c in Categorie.objects.filter(espace__in=espaces).order_by("id"):
        mapping.setdefault(c.nom.lower(), c)
    return mapping


def lister_produits_admin():
    espaces = _espaces_produits()
    cat_map = _cat_canon_map(espaces)
    qs = Produit.objects.filter(espace__in=espaces).select_related("categorie", "espace").order_by("id")
    groupes = defaultdict(list)
    for p in qs:
        groupes[p.nom.lower()].append(p)
    return sorted(
        [_construire_repr_produit(rows, cat_map) for rows in groupes.values()],
        key=lambda item: item["nom"].lower(),
    )


def _valider_espaces_produits(slugs, espaces_valides):
    par_slug = {e.slug: e for e in espaces_valides}
    inconnus = [s for s in slugs if s not in par_slug]
    if inconnus:
        raise ErreurMetier(f"Espace de vente invalide : {', '.join(inconnus)}.", 400)
    return [par_slug[s] for s in slugs]


def _obtenir_ou_creer_cat_espace(espace, nom_cat):
    cat = Categorie.objects.filter(espace=espace, nom__iexact=nom_cat).first()
    if not cat:
        cat = Categorie.objects.create(espace=espace, nom=nom_cat)
    return cat


@transaction.atomic
def creer_produit_admin(donnees):
    espaces_valides = _espaces_produits()
    espaces_cibles = _valider_espaces_produits(donnees["espaces"], espaces_valides)
    nom = donnees["nom"]
    if Produit.objects.filter(espace__in=espaces_valides, nom__iexact=nom).exists():
        raise ErreurMetier("Ce produit existe déjà.", 409)
    cat_ref = Categorie.objects.filter(espace__in=espaces_valides, pk=donnees["categorie"]).first()
    if not cat_ref:
        raise ErreurMetier("Catégorie de produit inconnue.", 400)

    crees = []
    for espace in espaces_cibles:
        cat_e = _obtenir_ou_creer_cat_espace(espace, cat_ref.nom)
        crees.append(
            Produit.objects.create(
                espace=espace,
                categorie=cat_e,
                nom=nom,
                prix=donnees["prix"],
                actif=donnees.get("actif", True),
            )
        )
    _invalider_caches_espaces(espaces_cibles)
    return _construire_repr_produit(crees, _cat_canon_map(espaces_valides))


@transaction.atomic
def modifier_produit_admin(pk, donnees, acteur, request=None):
    espaces_valides = _espaces_produits()
    cible = Produit.objects.select_related("categorie", "espace").filter(espace__in=espaces_valides, pk=pk).first()
    if not cible:
        raise ErreurMetier("Produit introuvable.", 404)

    ancien_nom = cible.nom
    ancien_prix = cible.prix
    membres = list(
        Produit.objects.select_related("categorie", "espace").filter(
            espace__in=espaces_valides, nom__iexact=ancien_nom
        )
    )
    nouveau_nom = donnees.get("nom", ancien_nom)
    if nouveau_nom.lower() != ancien_nom.lower():
        if Produit.objects.filter(espace__in=espaces_valides, nom__iexact=nouveau_nom).exclude(
            pk__in=[m.pk for m in membres]
        ).exists():
            raise ErreurMetier("Ce nom de produit existe déjà.", 409)

    if "categorie" in donnees:
        cat_ref = Categorie.objects.filter(espace__in=espaces_valides, pk=donnees["categorie"]).first()
        if not cat_ref:
            raise ErreurMetier("Catégorie de produit inconnue.", 400)
        nom_cat = cat_ref.nom
    else:
        nom_cat = cible.categorie.nom

    nouveau_prix = donnees.get("prix", ancien_prix)
    actifs_avant = [m for m in membres if m.actif]
    espaces_avant = {m.espace.slug for m in (actifs_avant if actifs_avant else membres)}
    slugs_cibles = donnees.get("espaces", list(espaces_avant))
    espaces_cibles = _valider_espaces_produits(slugs_cibles, espaces_valides)
    cibles_par_slug = {e.slug: e for e in espaces_cibles}
    nouvel_actif = donnees.get("actif", bool(actifs_avant))

    par_slug_existant = {m.espace.slug: m for m in membres}
    resultat_rows = []
    for slug, espace in cibles_par_slug.items():
        cat_e = _obtenir_ou_creer_cat_espace(espace, nom_cat)
        if slug in par_slug_existant:
            p = par_slug_existant[slug]
            p.nom = nouveau_nom
            p.categorie = cat_e
            p.prix = nouveau_prix
            p.actif = nouvel_actif
            p.save(update_fields=["nom", "categorie", "prix", "actif", "modifie_le"])
            resultat_rows.append(p)
        else:
            resultat_rows.append(
                Produit.objects.create(
                    espace=espace,
                    categorie=cat_e,
                    nom=nouveau_nom,
                    prix=nouveau_prix,
                    actif=nouvel_actif,
                )
            )

    # Les espaces retirés sont désactivés sans suppression (préserve les factures existantes).
    for slug, p in par_slug_existant.items():
        if slug not in cibles_par_slug:
            p.nom = nouveau_nom
            p.prix = nouveau_prix
            p.actif = False
            p.save(update_fields=["nom", "prix", "actif", "modifie_le"])
            resultat_rows.append(p)

    if nouveau_prix != ancien_prix:
        journaliser(
            JournalAudit.Action.PRIX_MODIFIE,
            acteur=acteur,
            espace=cible.espace,
            objet=cible,
            details={"produit": nouveau_nom, "ancien_prix": ancien_prix, "nouveau_prix": nouveau_prix},
            request=request,
        )
    _invalider_caches_espaces(espaces_valides)
    return _construire_repr_produit(resultat_rows, _cat_canon_map(espaces_valides))
