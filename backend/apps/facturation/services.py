import uuid
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from apps.audit.models import JournalAudit
from apps.audit.services import journaliser
from apps.catalogue.models import Produit
from apps.core.exceptions import ErreurMetier
from .models import CleIdempotence, Facture, LigneFacture, SequenceFacture
from .serializers import normaliser_et_valider_nom_client, normaliser_et_valider_telephone_cg


@transaction.atomic
def creer_facture(*, utilisateur, espace, donnees, cle_idempotence=None):
    if cle_idempotence:
        try:
            cle = uuid.UUID(str(cle_idempotence))
        except ValueError as exc:
            raise ErreurMetier("Clé d’idempotence invalide.") from exc
        old = CleIdempotence.objects.select_related("facture").filter(utilisateur=utilisateur, cle=cle).first()
        if old:
            return old.facture, False

    lignes = donnees["lignes"]
    ids = [ligne["produit"] for ligne in lignes]
    produits = {p.id: p for p in Produit.objects.filter(espace=espace, actif=True, id__in=ids)}
    if len(produits) != len(ids):
        raise ErreurMetier("Produit inconnu ou indisponible.")

    client = donnees.get("client", {}) or {}
    try:
        nom = normaliser_et_valider_nom_client(client.get("nom", ""))
        telephone = normaliser_et_valider_telephone_cg(client.get("telephone", ""))
    except serializers.ValidationError as exc:
        msg = exc.detail[0] if isinstance(exc.detail, list) else str(exc.detail)
        raise ErreurMetier(str(msg), 400) from exc

    if espace.type == "direction":
        raise ErreurMetier("Impossible de créer une facture sur l’espace Direction.", 400)
    if espace.type == "chambres":
        if not nom:
            raise ErreurMetier("Le nom du client est obligatoire.")
        if not telephone:
            raise ErreurMetier("Le numéro de téléphone du client est obligatoire.")
    elif not nom:
        nom = "Client passage"

    annee = timezone.localdate().year
    seq, _ = SequenceFacture.objects.select_for_update().get_or_create(annee=annee)
    seq.dernier_numero += 1
    seq.save(update_fields=["dernier_numero"])
    total = sum(produits[x["produit"]].prix * x["quantite"] for x in lignes)
    facture = Facture.objects.create(
        espace=espace,
        numero=f"FAC-{annee}-{seq.dernier_numero:04d}",
        emise_par=utilisateur,
        client_nom=nom,
        client_telephone=telephone,
        total=total,
    )
    LigneFacture.objects.bulk_create(
        [
            LigneFacture(
                facture=facture,
                produit=produits[x["produit"]],
                nom=produits[x["produit"]].nom,
                prix_unitaire=produits[x["produit"]].prix,
                quantite=x["quantite"],
                total_ligne=produits[x["produit"]].prix * x["quantite"],
            )
            for x in lignes
        ]
    )
    if cle_idempotence:
        CleIdempotence.objects.create(utilisateur=utilisateur, cle=cle, facture=facture)
    journaliser(JournalAudit.Action.FACTURE_CREEE, utilisateur, espace, facture)
    cache.delete(f"tableau-bord:{espace.pk}")
    return facture, True


@transaction.atomic
def annuler_facture(*, utilisateur, espace, facture_id, raison):
    facture = Facture.objects.select_for_update().filter(espace=espace, pk=facture_id).first()
    if not facture:
        raise ErreurMetier("Ressource introuvable.", 404)
    raison = " ".join(raison.split())
    if not raison:
        raise ErreurMetier("La raison de l’annulation est obligatoire.")
    if facture.statut == Facture.Statut.ANNULEE:
        raise ErreurMetier("Cette facture est déjà annulée.", 409)
    facture.statut = Facture.Statut.ANNULEE
    facture.annulee_le = timezone.now()
    facture.annulee_par = utilisateur
    facture.annulation_raison = raison
    facture.save(_annulation=True)
    journaliser(JournalAudit.Action.FACTURE_ANNULEE, utilisateur, espace, facture, {"raison": raison})
    cache.delete(f"tableau-bord:{espace.pk}")
    return facture
