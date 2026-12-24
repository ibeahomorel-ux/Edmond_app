import getpass
import os
import random
import secrets
import sys
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.audit.models import JournalAudit
from apps.audit.services import journaliser
from apps.catalogue.models import Categorie, Produit
from apps.comptes.models import AccesEspace, Utilisateur
from apps.espaces.models import Espace
from apps.etablissement.models import Etablissement
from apps.facturation.models import Facture, LigneFacture, SequenceFacture

# Catalogue aligné sur les icônes frontend (frontend/src/icons.jsx)
PRODUITS_DEMO = [
    ("Cocktail Maison", 5000, "Boissons"),
    ("Jus Naturel", 3000, "Boissons"),
    ("Café Expresso", 2000, "Boissons"),
    ("Eau Minérale", 1000, "Boissons"),
    ("Coca-Cola", 1500, "Boissons"),
    ("Smoothie Fruits", 4000, "Boissons"),
    ("Bière locale", 2000, "Boissons"),
    ("Thé", 1500, "Boissons"),
    ("Vin rouge", 6000, "Boissons"),
    ("Brochette Mixte", 7000, "Plats"),
    ("Salade Composée", 5500, "Plats"),
    ("Burger Maison", 6500, "Plats"),
    ("Soupe du Jour", 3500, "Plats"),
    ("Pizza", 8000, "Plats"),
    ("Poisson grillé", 9000, "Plats"),
    ("Sandwich", 4000, "Plats"),
    ("Tarte Dessert", 4000, "Desserts"),
    ("Glace Vanille", 2500, "Desserts"),
    ("Crêpe", 3000, "Desserts"),
    ("Fruits frais", 3500, "Desserts"),
    ("Brownie", 3000, "Desserts"),
    ("Frites", 2500, "Autres"),
    ("Cacahuètes", 1000, "Autres"),
    ("Beignets", 1500, "Autres"),
]

CATEGORIES_CHAMBRES = [
    ("Standard", 101, 10, 25000),
    ("Confort", 201, 6, 35000),
    ("Suite", 301, 4, 60000),
    ("VIP", 401, 4, 90000),
]

CLIENTS_DEMO = [
    ("Mireille Okemba", "065123456"),
    ("Jean-Claude Ndinga", "066234567"),
    ("Sandrine Mabiala", "057345678"),
    ("Patrick Loemba", "068456789"),
    ("Grâce Moukala", "059567890"),
    ("Armand Tsiba", "064112233"),
    ("Clarisse Bouesso", "045223344"),
    ("Hervé Ngoma", "056334455"),
]

RAISONS_ANNULATION = [
    "Erreur sur le prix",
    "Erreur de quantité",
    "Demande du client",
    "Erreur de saisie",
]


def _verifier_securite_environnement(confirm_demo):
    if settings.DEBUG:
        return
    if not getattr(settings, "DEMO_SEED_ENABLED", False) or not confirm_demo:
        raise CommandError(
            "Exécution refusée hors DEBUG=True. Pour un environnement de staging/test uniquement, "
            "définissez DEMO_SEED_ENABLED=True ET passez l'option --confirm-demo. "
            "Ne jamais exécuter sur une base de production."
        )


def _resoudre_mot_de_passe(password_opt, has_new_users, reset_passwords):
    if not has_new_users and not reset_passwords:
        return None

    pwd = (password_opt or os.environ.get("DEMO_USER_PASSWORD") or "").strip()
    genere = False

    if not pwd:
        if not settings.DEBUG:
            raise CommandError(
                "Hors DEBUG=True, définissez la variable d'environnement DEMO_USER_PASSWORD "
                "(10+ caractères) ou passez --password."
            )
        if sys.stdin.isatty():
            pwd = getpass.getpass("Mot de passe pour les comptes de démonstration (10+ caractères) : ")
        else:
            pwd = f"Demo-{secrets.token_urlsafe(12)}"
            genere = True

    if len(pwd) < 10:
        raise CommandError("Le mot de passe de démonstration doit contenir au moins 10 caractères.")
    try:
        validate_password(pwd)
    except DjangoValidationError as exc:
        raise CommandError(f"Mot de passe de démonstration refusé : {exc.messages[0]}") from exc

    return pwd, genere


class Command(BaseCommand):
    help = "Alimente la base de données avec des données de démonstration réalistes et idempotentes."

    def add_arguments(self, parser):
        parser.add_argument(
            "--password",
            type=str,
            default="",
            help="Mot de passe initial des comptes de démo (préférez DEMO_USER_PASSWORD).",
        )
        parser.add_argument(
            "--reset-passwords",
            action="store_true",
            help="Réinitialise le mot de passe des comptes de démo déjà existants.",
        )
        parser.add_argument(
            "--confirm-demo",
            action="store_true",
            help="Confirmation explicite requise lorsque DEBUG=False (staging uniquement).",
        )

    def handle(self, *args, **options):
        _verifier_securite_environnement(options["confirm_demo"])
        reset_passwords = options["reset_passwords"]

        # Déterminer s'il faudra définir un mot de passe
        comptes_spec = [
            {
                "username": "admin.edmond",
                "nom_affiche": "Administrateur Edmond",
                "is_active": True,
                "acces": [
                    ("reception", AccesEspace.Role.ADMIN, True),
                    ("lounge-bar", AccesEspace.Role.ADMIN, True),
                    ("terrasse", AccesEspace.Role.ADMIN, True),
                    ("direction", AccesEspace.Role.ADMIN, True),
                ],
            },
            {
                "username": "direction.edmond",
                "nom_affiche": "Directeur Edmond",
                "is_active": True,
                "acces": [
                    ("direction", AccesEspace.Role.DIRECTEUR, False),
                ],
            },
            {
                "username": "reception.caissier",
                "nom_affiche": "Christian M.",
                "is_active": True,
                "acces": [("reception", AccesEspace.Role.CAISSIER, False)],
            },
            {
                "username": "reception.gerant",
                "nom_affiche": "Nadine B.",
                "is_active": True,
                "acces": [("reception", AccesEspace.Role.GERANT, True)],
            },
            {
                "username": "lounge.caissier",
                "nom_affiche": "Marie K.",
                "is_active": True,
                "acces": [("lounge-bar", AccesEspace.Role.CAISSIER, True)],
            },
            {
                "username": "terrasse.caissier",
                "nom_affiche": "Patrick N.",
                "is_active": True,
                "acces": [("terrasse", AccesEspace.Role.CAISSIER, False)],
            },
            {
                "username": "terrasse.gerant",
                "nom_affiche": "Prince N.",
                "is_active": True,
                "acces": [
                    ("terrasse", AccesEspace.Role.GERANT, True),
                    ("lounge-bar", AccesEspace.Role.GERANT, True),
                ],
            },
            {
                "username": "inactif.demo",
                "nom_affiche": "Ancien Employé",
                "is_active": False,
                "acces": [("terrasse", AccesEspace.Role.CAISSIER, False)],
            },
        ]

        existants = set(
            Utilisateur.objects.filter(
                username__in=[c["username"] for c in comptes_spec]
            ).values_list("username", flat=True)
        )
        has_new_users = any(c["username"] not in existants for c in comptes_spec)
        pwd_info = _resoudre_mot_de_passe(options["password"], has_new_users, reset_passwords)
        password_value, password_generated = pwd_info if pwd_info else (None, False)

        with transaction.atomic():
            # 1. Établissement (singleton)
            etablissement, _ = Etablissement.objects.update_or_create(
                pk=1,
                defaults={
                    "nom": "Hôtel Edmond",
                    "slogan": "Service d’exception",
                    "adresse": "Avenue Félix Éboué, Centre-ville, Brazzaville",
                    "ville": "Brazzaville",
                    "telephone": "+242 06 400 20 10",
                },
            )

            # 2. Espaces de travail
            espaces_map = {}
            espaces_spec = [
                (
                    "reception",
                    "Réception",
                    "réception",
                    "Espace réception",
                    "chambres",
                    "reception",
                    "Enregistrez les séjours, facturez les chambres et suivez les réservations.",
                    1,
                ),
                (
                    "lounge-bar",
                    "Lounge-Bar",
                    "lounge-bar",
                    "Espace lounge-bar",
                    "produits",
                    "lounge",
                    "Saisissez les consommations du lounge-bar et éditez vos tickets en un clic.",
                    2,
                ),
                (
                    "terrasse",
                    "Terrasse",
                    "terrasse",
                    "Espace terrasse",
                    "produits",
                    "terrasse",
                    "Gérez les commandes de la terrasse, encaissez et imprimez les factures.",
                    3,
                ),
                (
                    "direction",
                    "Direction",
                    "direction",
                    "Espace direction",
                    "direction",
                    "direction",
                    "Consultez le chiffre d’affaires global, les ventes par espace et l’occupation des chambres.",
                    4,
                ),
            ]
            for slug, nom, nom_court, titre, typ, icone, desc, ordre in espaces_spec:
                espace, _ = Espace.objects.update_or_create(
                    slug=slug,
                    defaults={
                        "nom": nom,
                        "nom_court": nom_court,
                        "titre": titre,
                        "type": typ,
                        "icone": icone,
                        "description": desc,
                        "ordre": ordre,
                        "actif": True,
                    },
                )
                espaces_map[slug] = espace

            reception = espaces_map["reception"]
            lounge = espaces_map["lounge-bar"]
            terrasse = espaces_map["terrasse"]

            # 3. Catégories et chambres (Réception)
            nb_chambres_creees = 0
            for ordre, (cat_nom, premier, nb, prix) in enumerate(CATEGORIES_CHAMBRES):
                cat, _ = Categorie.objects.update_or_create(
                    espace=reception,
                    nom=cat_nom,
                    defaults={"ordre": ordre, "prix_nuit": prix},
                )
                for idx in range(nb):
                    numero = premier + idx
                    # Chambre 110 marquée indisponible pour tester la gestion des disponibilités
                    est_dispo = not (cat_nom == "Standard" and numero == 110)
                    _, created = Produit.objects.get_or_create(
                        espace=reception,
                        nom=f"{cat_nom} {numero}",
                        defaults={
                            "categorie": cat,
                            "prix": prix,
                            "actif": est_dispo,
                            "ordre": idx,
                        },
                    )
                    if created:
                        nb_chambres_creees += 1

            # 4. Catégories et produits (Lounge-Bar & Terrasse)
            nb_produits_crees = 0
            for espace in (lounge, terrasse):
                cat_noms = (
                    ["Boissons", "Desserts", "Autres"]
                    if espace == lounge
                    else ["Boissons", "Plats", "Desserts", "Autres"]
                )
                cat_map = {}
                for ordre, cat_nom in enumerate(cat_noms):
                    cat_obj, _ = Categorie.objects.get_or_create(
                        espace=espace, nom=cat_nom, defaults={"ordre": ordre}
                    )
                    cat_map[cat_nom] = cat_obj
                for ordre, (nom, prix, cat_nom) in enumerate(PRODUITS_DEMO):
                    if espace == lounge and cat_nom == "Plats":
                        continue
                    _, created = Produit.objects.get_or_create(
                        espace=espace,
                        nom=nom,
                        defaults={
                            "categorie": cat_map[cat_nom],
                            "prix": prix,
                            "actif": True,
                            "ordre": ordre,
                        },
                    )
                    if created:
                        nb_produits_crees += 1

            # 5. Utilisateurs & permissions distinctes
            users_map = {}
            nb_users_crees = 0
            for spec in comptes_spec:
                user, created = Utilisateur.objects.get_or_create(
                    username=spec["username"],
                    defaults={
                        "nom_affiche": spec["nom_affiche"],
                        "is_active": spec["is_active"],
                    },
                )
                if created:
                    nb_users_crees += 1
                    user.set_password(password_value)
                    user.save(update_fields=["password"])
                elif reset_passwords and password_value:
                    user.set_password(password_value)
                    user.nom_affiche = spec["nom_affiche"]
                    user.is_active = spec["is_active"]
                    user.save(update_fields=["password", "nom_affiche", "is_active"])

                for slug, role, peut_annuler in spec["acces"]:
                    AccesEspace.objects.update_or_create(
                        utilisateur=user,
                        espace=espaces_map[slug],
                        defaults={
                            "role": role,
                            "peut_annuler_factures": peut_annuler,
                            "actif": True,
                        },
                    )
                users_map[spec["username"]] = user

            # 6. Factures historiques réalistes (idempotent : sauté si des factures existent déjà)
            nb_factures_creees = 0
            nb_annulees = 0
            if not Facture.objects.exists():
                rng = random.Random(20261222)
                now = timezone.localtime()
                today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

                def emettre(espace, emetteur, dt, lignes_raw, client_nom="", client_tel="", annuleur=None, raison=None):
                    nonlocal nb_factures_creees, nb_annulees
                    annee = dt.year
                    seq, _ = SequenceFacture.objects.select_for_update().get_or_create(annee=annee)
                    seq.dernier_numero += 1
                    seq.save(update_fields=["dernier_numero"])
                    total = sum(p.prix * q for p, q in lignes_raw)
                    facture = Facture.objects.create(
                        espace=espace,
                        numero=f"FAC-{annee}-{seq.dernier_numero:04d}",
                        emise_le=dt,
                        emise_par=emetteur,
                        client_nom=client_nom,
                        client_telephone=client_tel,
                        total=total,
                    )
                    LigneFacture.objects.bulk_create(
                        [
                            LigneFacture(
                                facture=facture,
                                produit=p,
                                nom=p.nom,
                                prix_unitaire=p.prix,
                                quantite=q,
                                total_ligne=p.prix * q,
                            )
                            for p, q in lignes_raw
                        ]
                    )
                    journaliser(JournalAudit.Action.FACTURE_CREEE, emetteur, espace, facture)
                    nb_factures_creees += 1
                    if annuleur and raison:
                        facture.statut = Facture.Statut.ANNULEE
                        facture.annulee_le = min(now, dt + timedelta(minutes=25))
                        facture.annulee_par = annuleur
                        facture.annulation_raison = raison
                        facture.save(_annulation=True)
                        journaliser(
                            JournalAudit.Action.FACTURE_ANNULEE,
                            annuleur,
                            espace,
                            facture,
                            {"raison": raison},
                        )
                        nb_annulees += 1

                # Dates réparties : aujourd'hui, hier, 6 derniers jours, 6 dernières semaines, 9 mois
                offsets_jours = (
                    [0, 0, 0, 0]  # aujourd'hui
                    + [1, 1, 1]  # hier
                    + [2, 3, 4, 5, 6]  # 7 derniers jours
                    + [10, 14, 18, 24, 30, 38]  # 6 dernières semaines
                    + [45, 62, 80, 95, 115, 138, 160, 185, 210, 240, 265, 295]  # ~10 mois
                )

                chambres_actives = list(Produit.objects.filter(espace=reception, actif=True).order_by("id"))
                lounge_prods = list(Produit.objects.filter(espace=lounge, actif=True).order_by("id"))
                terrasse_prods = list(Produit.objects.filter(espace=terrasse, actif=True).order_by("id"))

                configs = [
                    (
                        reception,
                        chambres_actives,
                        users_map["reception.caissier"],
                        users_map["reception.gerant"],
                        True,
                    ),
                    (
                        lounge,
                        lounge_prods,
                        users_map["lounge.caissier"],
                        users_map["terrasse.gerant"],
                        False,
                    ),
                    (
                        terrasse,
                        terrasse_prods,
                        users_map["terrasse.caissier"],
                        users_map["terrasse.gerant"],
                        False,
                    ),
                ]

                for espace, catalogue, caissier, gerant, est_chambres in configs:
                    for idx, jours_avant in enumerate(offsets_jours):
                        if jours_avant == 0:
                            # Toujours <= maintenant pour les factures d'aujourd'hui
                            minute_max = max(5, now.hour * 60 + now.minute - 2)
                            dt = today_start + timedelta(minutes=rng.randint(1, minute_max))
                        else:
                            dt = today_start - timedelta(days=jours_avant) + timedelta(
                                hours=rng.randint(8, 21), minutes=rng.randint(0, 59)
                            )

                        if est_chambres:
                            nb_lignes = rng.choice([1, 1, 2])
                            choisis = rng.sample(catalogue, nb_lignes)
                            lignes = [(p, rng.randint(1, 4)) for p in choisis]
                            client_nom, client_tel = rng.choice(CLIENTS_DEMO)
                        else:
                            nb_lignes = rng.randint(1, 4)
                            choisis = rng.sample(catalogue, nb_lignes)
                            lignes = [(p, rng.randint(1, 3)) for p in choisis]
                            if idx % 3 == 0:
                                client_nom, client_tel = rng.choice(CLIENTS_DEMO)
                            else:
                                client_nom, client_tel = "Client passage", ""

                        # 2 factures annulées par espace (une récente, une plus ancienne)
                        if idx in {3, 9}:
                            emettre(
                                espace,
                                caissier,
                                dt,
                                lignes,
                                client_nom,
                                client_tel,
                                annuleur=gerant,
                                raison=RAISONS_ANNULATION[(idx + len(espace.slug)) % len(RAISONS_ANNULATION)],
                            )
                        else:
                            emettre(espace, caissier, dt, lignes, client_nom, client_tel)

            for espace in espaces_map.values():
                cache.delete(f"tableau-bord:{espace.pk}")

        self.stdout.write(self.style.SUCCESS(f"Établissement prêt : {etablissement.nom}"))
        self.stdout.write(
            f"Chambres créées : {nb_chambres_creees} (total : {Produit.objects.filter(espace=reception).count()})"
        )
        self.stdout.write(
            f"Produits créés : {nb_produits_crees} "
            f"(lounge : {Produit.objects.filter(espace=lounge).count()}, "
            f"terrasse : {Produit.objects.filter(espace=terrasse).count()})"
        )
        self.stdout.write(
            f"Utilisateurs créés : {nb_users_crees} | "
            f"Factures créées : {nb_factures_creees} (dont {nb_annulees} annulées)"
        )
        if nb_factures_creees == 0:
            self.stdout.write("Factures déjà présentes : aucune facture fictive ajoutée (idempotence).")
        self.stdout.write(
            "Comptes démo : admin.edmond, direction.edmond, reception.caissier, reception.gerant, "
            "lounge.caissier, terrasse.caissier, terrasse.gerant, inactif.demo (désactivé)"
        )
        if password_generated:
            self.stdout.write(
                self.style.WARNING(
                    f"Mot de passe généré aléatoirement pour cette exécution (à noter) : {password_value}"
                )
            )
