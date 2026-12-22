from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from apps.catalogue.models import Categorie, Produit
from apps.espaces.models import Espace
from apps.etablissement.models import Etablissement
from apps.comptes.models import AccesEspace, Utilisateur
from apps.facturation.models import Facture
from apps.facturation.services import creer_facture

PRODUITS=[("Cocktail Maison",5000,"Boissons"),("Jus Naturel",3000,"Boissons"),("Café Expresso",2000,"Boissons"),("Brochette Mixte",7000,"Plats"),("Eau Minérale",1000,"Boissons"),("Coca-Cola",1500,"Boissons"),("Smoothie Fruits",4000,"Boissons"),("Tarte Dessert",4000,"Desserts"),("Salade Composée",5500,"Plats"),("Burger Maison",6500,"Plats"),("Frites",2500,"Autres"),("Soupe du Jour",3500,"Plats"),("Glace Vanille",2500,"Desserts"),("Bière locale",2000,"Boissons"),("Pizza",8000,"Plats"),("Poisson grillé",9000,"Plats"),("Crêpe",3000,"Desserts"),("Thé",1500,"Boissons"),("Cacahuètes",1000,"Autres"),("Fruits frais",3500,"Desserts"),("Vin rouge",6000,"Boissons"),("Sandwich",4000,"Plats"),("Beignets",1500,"Autres"),("Brownie",3000,"Desserts")]

class Command(BaseCommand):
    def handle(self, *args, **kwargs):
        if not settings.DEBUG: raise CommandError("Cette commande est réservée au développement.")
        Etablissement.objects.update_or_create(pk=1, defaults={"nom":"Hôtel Edmond","slogan":"Service d’exception","adresse":"Brazzaville, Congo","ville":"Brazzaville","telephone":""})
        espaces=[]
        for slug, nom, typ, icone in [("reception","Réception","chambres","reception"),("lounge-bar","Lounge-Bar","produits","lounge"),("terrasse","Terrasse","produits","terrasse")]:
            espace,_=Espace.objects.update_or_create(slug=slug, defaults={"nom":nom,"nom_court":nom.lower(),"titre":f"Espace {nom.lower()}","type":typ,"icone":icone,"actif":True}); espaces.append(espace)
        reception, lounge, terrasse=espaces
        for espace in espaces:
            noms=["Standard","Confort","Suite","VIP"] if espace==reception else (["Boissons","Desserts","Autres"] if espace==lounge else ["Boissons","Plats","Desserts","Autres"])
            for ordre,nom in enumerate(noms): Categorie.objects.get_or_create(espace=espace, nom=nom, defaults={"ordre":ordre})
        for categorie, premier, nb, prix in [("Standard",101,10,25000),("Confort",201,6,35000),("Suite",301,4,60000),("VIP",401,4,90000)]:
            cat,_=Categorie.objects.update_or_create(espace=reception,nom=categorie,defaults={"prix_nuit":prix})
            for n in range(premier,premier+nb): Produit.objects.get_or_create(espace=reception,nom=f"{categorie} {n}",defaults={"categorie":cat,"prix":prix})
        for espace in (lounge,terrasse):
            for nom,prix,categorie in PRODUITS:
                if espace==lounge and categorie=="Plats": continue
                Produit.objects.get_or_create(espace=espace,nom=nom,defaults={"categorie":Categorie.objects.get(espace=espace,nom=categorie),"prix":prix})
        comptes=[
            ("demo-caissier", "Caissier Démo", "caissier"),
            ("demo-gerant", "Gérant Démo", "gerant"),
            ("demo-admin", "Admin Démo", "admin"),
        ]
        for username, nom, role in comptes:
            utilisateur, cree = Utilisateur.objects.get_or_create(username=username, defaults={"nom_affiche":nom})
            # Identifiants connus, strictement en base de développement, pour Swagger.
            utilisateur.set_password("Demo-EspacePro-2026!")
            utilisateur.save(update_fields=["password"])
            for espace in espaces:
                AccesEspace.objects.update_or_create(utilisateur=utilisateur, espace=espace, defaults={"role":role, "actif":True})
        if not Facture.objects.exists():
            gerant=Utilisateur.objects.get(username="demo-gerant")
            for position, espace in enumerate(espaces):
                produits=list(Produit.objects.filter(espace=espace, actif=True).order_by("id")[:4])
                for vente in range(20):
                    lignes=[{"produit": produits[vente % len(produits)].pk, "quantite": (vente % 3) + 1}]
                    client={"nom": f"Client démo {vente + 1}", "telephone": f"060000{vente:04d}"} if espace.type == "chambres" else {}
                    creer_facture(utilisateur=gerant, espace=espace, donnees={"client": client, "lignes": lignes})
        self.stdout.write(self.style.SUCCESS("Données de démonstration chargées."))
        self.stdout.write("Comptes de développement : demo-caissier, demo-gerant, demo-admin")
        self.stdout.write("Mot de passe (DEBUG uniquement) : Demo-EspacePro-2026!")
