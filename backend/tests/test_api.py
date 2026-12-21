import pytest
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.catalogue.models import Categorie, Produit
from apps.comptes.models import AccesEspace, Utilisateur
from apps.espaces.models import Espace


@pytest.fixture
def espace(db):
    return Espace.objects.create(slug="terrasse", nom="Terrasse", type="produits")


@pytest.fixture
def utilisateur(espace):
    user=Utilisateur.objects.create_user(username="caissier", password="motdepasse-solide")
    AccesEspace.objects.create(utilisateur=user, espace=espace, role="caissier")
    return user


def client_auth(user):
    client=APIClient(); client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


def test_espace_protege_requiert_jwt():
    assert APIClient().get("/api/espaces/inconnu/produits/").status_code == 401


def test_facture_ignore_les_prix_client(utilisateur, espace):
    categorie=Categorie.objects.create(espace=espace, nom="Boissons")
    produit=Produit.objects.create(espace=espace, categorie=categorie, nom="Jus", prix=3000)
    response=client_auth(utilisateur).post("/api/espaces/terrasse/factures/", {"lignes":[{"produit":produit.pk,"quantite":2}]}, format="json", HTTP_IDEMPOTENCY_KEY="b1f6c8de-0c1a-4f6e-9d57-3a2f6d9a1a11")
    assert response.status_code == 201
    assert response.json()["total"] == 6000


def test_caissier_ne_peut_annuler(utilisateur, espace):
    categorie=Categorie.objects.create(espace=espace, nom="Boissons")
    produit=Produit.objects.create(espace=espace, categorie=categorie, nom="Jus", prix=3000)
    client=client_auth(utilisateur)
    facture=client.post("/api/espaces/terrasse/factures/", {"lignes":[{"produit":produit.pk,"quantite":1}]}, format="json", HTTP_IDEMPOTENCY_KEY="b1f6c8de-0c1a-4f6e-9d57-3a2f6d9a1a12").json()
    assert client.post(f"/api/espaces/terrasse/factures/{facture['id']}/annuler/", {"raison":"test"}, format="json").status_code == 403
