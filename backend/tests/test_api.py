import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.models import JournalAudit
from apps.catalogue.models import Categorie, Produit
from apps.comptes.models import AccesEspace, SessionUtilisateur, Utilisateur
from apps.espaces.models import Espace
from apps.etablissement.models import Etablissement
from apps.facturation.models import Facture

MOT_DE_PASSE_FORT = "EspacePro!2026-Securise"


@pytest.fixture
def etablissement(db):
    return Etablissement.objects.create(
        pk=1, nom="Hôtel Edmond", slogan="Excellence", adresse="Brazzaville", ville="Brazzaville"
    )


@pytest.fixture
def espaces(db):
    reception = Espace.objects.create(slug="reception", nom="Réception", type="chambres", ordre=1)
    lounge = Espace.objects.create(slug="lounge-bar", nom="Lounge-Bar", type="produits", ordre=2)
    terrasse = Espace.objects.create(slug="terrasse", nom="Terrasse", type="produits", ordre=3)
    direction = Espace.objects.create(
        slug="direction",
        nom="Direction",
        nom_court="direction",
        titre="Espace direction",
        description="Consultez les statistiques globales de l’établissement.",
        icone="direction",
        type="direction",
        ordre=4,
    )
    return {"reception": reception, "lounge-bar": lounge, "terrasse": terrasse, "direction": direction}


@pytest.fixture
def caissier_terrasse(espaces):
    user = Utilisateur.objects.create_user(
        username="caissier", password=MOT_DE_PASSE_FORT, nom_affiche="Caissier Test"
    )
    AccesEspace.objects.create(
        utilisateur=user, espace=espaces["terrasse"], role="caissier", peut_annuler_factures=False
    )
    return user


@pytest.fixture
def gerant_terrasse(espaces):
    user = Utilisateur.objects.create_user(
        username="gerant", password=MOT_DE_PASSE_FORT, nom_affiche="Gérant Test"
    )
    AccesEspace.objects.create(utilisateur=user, espace=espaces["terrasse"], role="gerant")
    return user


@pytest.fixture
def admin_user(espaces):
    user = Utilisateur.objects.create_user(
        username="admin", password=MOT_DE_PASSE_FORT, nom_affiche="Admin Test"
    )
    AccesEspace.objects.create(utilisateur=user, espace=espaces["terrasse"], role="admin")
    return user


def client_session(username, password=MOT_DE_PASSE_FORT, espace=None, admin=False):
    client = APIClient(enforce_csrf_checks=True)
    csrf_resp = client.get("/api/auth/csrf/")
    assert csrf_resp.status_code == 200
    token = client.cookies["csrftoken"].value
    if admin:
        resp = client.post(
            "/api/auth/connexion-admin/",
            {"identifiant": username, "mot_de_passe": password},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )
    else:
        resp = client.post(
            "/api/auth/connexion/",
            {"espace": espace, "identifiant": username, "mot_de_passe": password},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )
    assert resp.status_code == 200, resp.content
    client.csrf_token = client.cookies["csrftoken"].value
    return client


def headers(client, extra=None):
    data = {"HTTP_X_CSRFTOKEN": client.csrf_token}
    if extra:
        data.update(extra)
    return data


# ---------- 1. Routes publiques & protection CSRF ----------

def test_routes_publiques(etablissement, espaces):
    client = APIClient()
    assert client.get("/api/etablissement/").status_code == 200
    r = client.get("/api/espaces/")
    assert r.status_code == 200
    assert [e["slug"] for e in r.json()] == ["reception", "lounge-bar", "terrasse", "direction"]
    dir_item = next(e for e in r.json() if e["slug"] == "direction")
    assert dir_item["type"] == "direction"
    assert dir_item["description"]


def test_session_protege_et_csrf_exige(caissier_terrasse):
    client = APIClient(enforce_csrf_checks=True)
    assert client.get("/api/espaces/terrasse/produits/").status_code == 401
    assert client.get("/api/auth/session/").status_code == 401
    # Login sans jeton CSRF refusé en JSON
    resp = client.post(
        "/api/auth/connexion/",
        {"espace": "terrasse", "identifiant": "caissier", "mot_de_passe": MOT_DE_PASSE_FORT},
        format="json",
    )
    assert resp.status_code == 403
    assert "erreur" in resp.json()


def test_cookie_session_httponly_et_samesite(caissier_terrasse):
    client = APIClient(enforce_csrf_checks=True)
    client.get("/api/auth/csrf/")
    token = client.cookies["csrftoken"].value
    resp = client.post(
        "/api/auth/connexion/",
        {"espace": "terrasse", "identifiant": "caissier", "mot_de_passe": MOT_DE_PASSE_FORT},
        format="json",
        HTTP_X_CSRFTOKEN=token,
    )
    assert resp.status_code == 200
    cookie = resp.cookies["sessionid"]
    assert cookie["httponly"] is True
    assert cookie["samesite"] == "Strict"
    # Session courante accessible (inclut peut_annuler_factures)
    me = client.get("/api/auth/session/")
    assert me.status_code == 200
    assert me.json()["espace"] == "terrasse"
    assert me.json()["utilisateur"]["peut_annuler_factures"] is False
    # Déconnexion révoque la session
    csrf2 = client.cookies["csrftoken"].value
    assert client.post("/api/auth/deconnexion/", HTTP_X_CSRFTOKEN=csrf2).status_code == 204
    assert client.get("/api/auth/session/").status_code == 401


# ---------- 2. Isolation entre espaces & Facturation ----------

def test_isolation_inter_espaces(caissier_terrasse, espaces):
    client = client_session("caissier", espace="terrasse")
    assert client.get("/api/espaces/terrasse/produits/").status_code == 200
    assert client.get("/api/espaces/reception/produits/").status_code == 403
    assert client.get("/api/espaces/reception/factures/").status_code == 403
    assert client.get("/api/espaces/terrasse/tableau-de-bord/").status_code == 403


def test_facture_ignore_prix_client_et_idempotence(caissier_terrasse, espaces):
    cat = Categorie.objects.create(espace=espaces["terrasse"], nom="Boissons")
    prod = Produit.objects.create(espace=espaces["terrasse"], categorie=cat, nom="Jus", prix=3000)
    client = client_session("caissier", espace="terrasse")
    key = "b1f6c8de-0c1a-4f6e-9d57-3a2f6d9a1a11"
    r1 = client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 2}]},
        format="json",
        **headers(client, {"HTTP_IDEMPOTENCY_KEY": key}),
    )
    assert r1.status_code == 201
    assert r1.json()["total"] == 6000
    # Rejeu idempotent : pas de doublon
    r2 = client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 2}]},
        format="json",
        **headers(client, {"HTTP_IDEMPOTENCY_KEY": key}),
    )
    assert r2.status_code == 200
    assert r2.json()["id"] == r1.json()["id"]
    assert Facture.objects.count() == 1
    # Champ inconnu rejeté (mass assignment)
    r3 = client.post(
        "/api/espaces/terrasse/factures/",
        {"total": 1, "lignes": [{"produit": prod.pk, "quantite": 1}]},
        format="json",
        **headers(client),
    )
    assert r3.status_code == 400


def test_permissions_annulation_facture(caissier_terrasse, gerant_terrasse, espaces):
    cat = Categorie.objects.create(espace=espaces["terrasse"], nom="Boissons")
    prod = Produit.objects.create(espace=espaces["terrasse"], categorie=cat, nom="Jus", prix=3000)
    c_client = client_session("caissier", espace="terrasse")
    facture = c_client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 1}]},
        format="json",
        **headers(c_client),
    ).json()
    assert (
        c_client.post(
            f"/api/espaces/terrasse/factures/{facture['id']}/annuler/",
            {"raison": "Erreur"},
            format="json",
            **headers(c_client),
        ).status_code
        == 403
    )

    # Le gérant peut annuler, mais pas deux fois (409)
    g_client = client_session("gerant", espace="terrasse")
    ok = g_client.post(
        f"/api/espaces/terrasse/factures/{facture['id']}/annuler/",
        {"raison": "Erreur de saisie"},
        format="json",
        **headers(g_client),
    )
    assert ok.status_code == 200
    assert ok.json()["statut"] == "annulee"
    dup = g_client.post(
        f"/api/espaces/terrasse/factures/{facture['id']}/annuler/",
        {"raison": "Autre motif"},
        format="json",
        **headers(g_client),
    )
    assert dup.status_code == 409

    # Caissier explicitement autorisé peut annuler
    AccesEspace.objects.filter(utilisateur=caissier_terrasse).update(peut_annuler_factures=True)
    f2 = c_client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 1}]},
        format="json",
        **headers(c_client),
    ).json()
    c_client2 = client_session("caissier", espace="terrasse")
    assert (
        c_client2.post(
            f"/api/espaces/terrasse/factures/{f2['id']}/annuler/",
            {"raison": "Demande client"},
            format="json",
            **headers(c_client2),
        ).status_code
        == 200
    )


def test_tableau_de_bord_et_evolution(gerant_terrasse, espaces):
    cat = Categorie.objects.create(espace=espaces["terrasse"], nom="Boissons")
    prod = Produit.objects.create(espace=espaces["terrasse"], categorie=cat, nom="Eau", prix=1000)
    client = client_session("gerant", espace="terrasse")
    client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 3}]},
        format="json",
        **headers(client),
    )
    dash = client.get("/api/espaces/terrasse/tableau-de-bord/")
    assert dash.status_code == 200
    assert dash.json()["kpis"][0]["valeur"] == 3000
    for periode, attendu in [("jour", 7), ("semaine", 6), ("mois", 6)]:
        evo = client.get(f"/api/espaces/terrasse/tableau-de-bord/evolution/?periode={periode}")
        assert evo.status_code == 200
        assert len(evo.json()["points"]) == attendu
        assert all(p["libelle"] for p in evo.json()["points"])


# ---------- 3. Administration : Auth, Utilisateurs, Sessions ----------

def test_admin_auth_et_permissions(caissier_terrasse, admin_user):
    c = APIClient(enforce_csrf_checks=True)
    c.get("/api/auth/csrf/")
    csrf = c.cookies["csrftoken"].value
    # Un caissier ne peut pas se connecter sur /auth/connexion-admin/
    r = c.post(
        "/api/auth/connexion-admin/",
        {"identifiant": "caissier", "mot_de_passe": MOT_DE_PASSE_FORT},
        format="json",
        HTTP_X_CSRFTOKEN=csrf,
    )
    assert r.status_code == 401
    # Un caissier connecté ne peut pas appeler /admin-api/utilisateurs/
    cc = client_session("caissier", espace="terrasse")
    assert cc.get("/api/admin-api/utilisateurs/").status_code == 403


def test_admin_utilisateurs_crud_et_securite(admin_user, espaces):
    client = client_session("admin", admin=True)
    # Mot de passe obligatoire à la création
    bad = client.post(
        "/api/admin-api/utilisateurs/",
        {"nom": "Marie", "identifiant": "marie", "role": "caissier", "espaces": ["terrasse"]},
        format="json",
        **headers(client),
    )
    assert bad.status_code == 400
    # Création valide
    ok = client.post(
        "/api/admin-api/utilisateurs/",
        {
            "nom": "Marie K.",
            "identifiant": "marie",
            "role": "caissier",
            "espaces": ["terrasse"],
            "peut_annuler_factures": True,
            "mot_de_passe": MOT_DE_PASSE_FORT,
        },
        format="json",
        **headers(client),
    )
    assert ok.status_code == 201
    uid = ok.json()["id"]
    assert ok.json()["peut_annuler_factures"] is True
    # Doublon identifiant -> 409
    dup = client.post(
        "/api/admin-api/utilisateurs/",
        {
            "nom": "Marie Bis",
            "identifiant": "marie",
            "role": "caissier",
            "espaces": ["terrasse"],
            "mot_de_passe": MOT_DE_PASSE_FORT,
        },
        format="json",
        **headers(client),
    )
    assert dup.status_code == 409
    # Impossible de se désactiver soi-même -> 409
    self_off = client.patch(
        f"/api/admin-api/utilisateurs/{admin_user.id}/",
        {"actif": False},
        format="json",
        **headers(client),
    )
    assert self_off.status_code == 409
    # Impossible de rétrograder le dernier admin actif -> 409
    demote = client.patch(
        f"/api/admin-api/utilisateurs/{admin_user.id}/",
        {"role": "caissier", "espaces": ["terrasse"]},
        format="json",
        **headers(client),
    )
    assert demote.status_code == 409
    # Désactiver un utilisateur révoque immédiatement sa session
    marie_client = client_session("marie", espace="terrasse")
    assert marie_client.get("/api/auth/session/").status_code == 200
    off = client.patch(
        f"/api/admin-api/utilisateurs/{uid}/",
        {"actif": False},
        format="json",
        **headers(client),
    )
    assert off.status_code == 200
    assert marie_client.get("/api/auth/session/").status_code == 401


def test_admin_sessions_supervision_et_revocation(admin_user, gerant_terrasse):
    g_client = client_session("gerant", espace="terrasse")
    a_client = client_session("admin", admin=True)
    sessions = a_client.get("/api/admin-api/sessions/").json()
    gerant_sess = next(s for s in sessions if s["utilisateur"]["nom"] == "Gérant Test")
    assert gerant_sess["utilisateur"]["role"] == "gerant"
    assert gerant_sess["espace"] == "terrasse"
    assert (
        a_client.post(
            f"/api/admin-api/sessions/{gerant_sess['id']}/revoquer/",
            **headers(a_client),
        ).status_code
        == 204
    )
    assert g_client.get("/api/auth/session/").status_code == 401


# ---------- 4. Administration : Chambres & Produits ----------

def test_admin_chambres_prix_et_immuabilite_facture(admin_user, espaces):
    a_client = client_session("admin", admin=True)
    cat = a_client.post(
        "/api/admin-api/categories-chambres/",
        {"nom": "Standard", "prix_nuit": 25000},
        format="json",
        **headers(a_client),
    )
    assert cat.status_code == 201
    cid = cat.json()["id"]
    ch = a_client.post(
        "/api/admin-api/chambres/",
        {"numero": "101", "categorie": cid},
        format="json",
        **headers(a_client),
    )
    assert ch.status_code == 201
    assert ch.json()["prix_nuit"] == 25000
    # Numéro en double -> 409
    assert (
        a_client.post(
            "/api/admin-api/chambres/",
            {"numero": "101", "categorie": cid},
            format="json",
            **headers(a_client),
        ).status_code
        == 409
    )
    # Suppression de catégorie utilisée -> 409
    assert a_client.delete(f"/api/admin-api/categories-chambres/{cid}/", **headers(a_client)).status_code == 409

    # Émettre une facture à 25 000 FCFA
    AccesEspace.objects.create(utilisateur=admin_user, espace=espaces["reception"], role="admin")
    rec_client = client_session("admin", espace="reception")
    fac = rec_client.post(
        "/api/espaces/reception/factures/",
        {"client": {"nom": "Jean Test", "telephone": "061234567"}, "lignes": [{"produit": ch.json()["id"], "quantite": 2}]},
        format="json",
        **headers(rec_client),
    ).json()
    assert fac["total"] == 50000

    # Changer le prix de la catégorie -> propage aux chambres mais PAS à la facture déjà émise
    upd = a_client.patch(
        f"/api/admin-api/categories-chambres/{cid}/",
        {"prix_nuit": 30000},
        format="json",
        **headers(a_client),
    )
    assert upd.status_code == 200
    rooms = a_client.get("/api/admin-api/chambres/").json()
    assert rooms[0]["prix_nuit"] == 30000
    assert Facture.objects.get(pk=fac["id"]).total == 50000
    assert JournalAudit.objects.filter(action=JournalAudit.Action.PRIX_MODIFIE).exists()


def test_admin_produits_multi_espaces(admin_user, espaces):
    a_client = client_session("admin", admin=True)
    cat = a_client.post(
        "/api/admin-api/categories-produits/",
        {"nom": "Boissons"},
        format="json",
        **headers(a_client),
    )
    assert cat.status_code == 201
    cid = cat.json()["id"]
    prod = a_client.post(
        "/api/admin-api/produits/",
        {"nom": "Jus Naturel", "categorie": cid, "prix": 1500, "espaces": ["lounge-bar", "terrasse"]},
        format="json",
        **headers(a_client),
    )
    assert prod.status_code == 201
    pid = prod.json()["id"]
    assert prod.json()["espaces"] == ["lounge-bar", "terrasse"]
    # Retirer lounge-bar -> seul terrasse reste actif (sans suppression)
    upd = a_client.patch(
        f"/api/admin-api/produits/{pid}/",
        {"espaces": ["terrasse"]},
        format="json",
        **headers(a_client),
    )
    assert upd.status_code == 200
    assert upd.json()["espaces"] == ["terrasse"]
    assert Produit.objects.filter(nom="Jus Naturel").count() == 2
    assert Produit.objects.get(espace=espaces["lounge-bar"], nom="Jus Naturel").actif is False
    # Suppression de catégorie utilisée -> 409
    assert a_client.delete(f"/api/admin-api/categories-produits/{cid}/", **headers(a_client)).status_code == 409


def test_purge_cles_idempotence(caissier_terrasse, espaces):
    from datetime import timedelta
    from io import StringIO
    from django.core.management import call_command
    from apps.facturation.models import CleIdempotence

    cat = Categorie.objects.create(espace=espaces["terrasse"], nom="Boissons")
    prod = Produit.objects.create(espace=espaces["terrasse"], categorie=cat, nom="Eau", prix=1000)
    client = client_session("caissier", espace="terrasse")
    k_old = "11111111-1111-4111-8111-111111111111"
    k_new = "22222222-2222-4222-8222-222222222222"
    client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 1}]},
        format="json",
        **headers(client, {"HTTP_IDEMPOTENCY_KEY": k_old}),
    )
    client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": prod.pk, "quantite": 1}]},
        format="json",
        **headers(client, {"HTTP_IDEMPOTENCY_KEY": k_new}),
    )
    CleIdempotence.objects.filter(cle=k_old).update(cree_le=timezone.now() - timedelta(hours=72))
    out = StringIO()
    call_command("purger_idempotence", stdout=out)
    assert not CleIdempotence.objects.filter(cle=k_old).exists()
    assert CleIdempotence.objects.filter(cle=k_new).exists()


# ---------- 5. Commande seed_demo_data ----------

@pytest.mark.django_db
def test_seed_demo_data_bloque_en_prod(settings):
    from django.core.management import call_command
    from django.core.management.base import CommandError

    settings.DEBUG = False
    settings.DEMO_SEED_ENABLED = False
    with pytest.raises(CommandError):
        call_command("seed_demo_data", password=MOT_DE_PASSE_FORT)

    settings.DEMO_SEED_ENABLED = True
    with pytest.raises(CommandError):
        call_command("seed_demo_data", password=MOT_DE_PASSE_FORT)


@pytest.mark.django_db
def test_seed_demo_data_complet_idempotent_et_coherences(settings):
    from django.core.management import call_command

    settings.DEBUG = True
    call_command("seed_demo_data", password=MOT_DE_PASSE_FORT)

    assert Espace.objects.count() == 4
    dir_space = Espace.objects.get(slug="direction")
    assert dir_space.type == Espace.Type.DIRECTION
    assert dir_space.description
    assert Produit.objects.filter(espace__slug="reception").count() == 24
    assert Produit.objects.filter(espace__slug="reception", actif=False).count() == 1
    assert Produit.objects.filter(espace__slug="lounge-bar").count() == 17
    assert Produit.objects.filter(espace__slug="terrasse").count() == 24
    assert Utilisateur.objects.count() == 8
    assert Facture.objects.count() == 90
    assert Facture.objects.filter(statut=Facture.Statut.ANNULEE).count() == 6

    # Cohérence des montants de toutes les factures
    for f in Facture.objects.prefetch_related("lignes"):
        assert f.total == sum(l.total_ligne for l in f.lignes.all())
        assert all(l.total_ligne == l.prix_unitaire * l.quantite for l in f.lignes.all())

    # Idempotence : une seconde exécution ne crée aucun doublon
    call_command("seed_demo_data", password=MOT_DE_PASSE_FORT)
    assert Espace.objects.count() == 4
    assert Produit.objects.filter(espace__slug="reception").count() == 24
    assert Utilisateur.objects.count() == 8
    assert Facture.objects.count() == 90

    # Vérification des connexions et restrictions par rôle / espace
    admin_c = client_session("admin.edmond", password=MOT_DE_PASSE_FORT, admin=True)
    assert admin_c.get("/api/admin-api/utilisateurs/").status_code == 200
    assert len(admin_c.get("/api/admin-api/chambres/").json()) == 24
    assert len(admin_c.get("/api/admin-api/produits/").json()) == 24

    dir_c = client_session("direction.edmond", password=MOT_DE_PASSE_FORT, espace="direction")
    assert dir_c.get("/api/direction/tableau-de-bord/").status_code == 200

    rec_c = client_session("reception.caissier", password=MOT_DE_PASSE_FORT, espace="reception")
    assert rec_c.get("/api/espaces/reception/produits/").status_code == 200
    assert rec_c.get("/api/espaces/terrasse/produits/").status_code == 403
    assert rec_c.get("/api/espaces/reception/tableau-de-bord/").status_code == 403

    rec_g = client_session("reception.gerant", password=MOT_DE_PASSE_FORT, espace="reception")
    assert rec_g.get("/api/espaces/reception/tableau-de-bord/").status_code == 200
    evo = rec_g.get("/api/espaces/reception/tableau-de-bord/evolution/?periode=mois").json()
    assert len(evo["points"]) == 6
    assert any(p["valeur"] > 0 for p in evo["points"])

    # Compte inactif refusé
    c = APIClient(enforce_csrf_checks=True)
    c.get("/api/auth/csrf/")
    csrf = c.cookies["csrftoken"].value
    r = c.post(
        "/api/auth/connexion/",
        {"espace": "terrasse", "identifiant": "inactif.demo", "mot_de_passe": MOT_DE_PASSE_FORT},
        format="json",
        HTTP_X_CSRFTOKEN=csrf,
    )
    assert r.status_code == 401


# ---------- 6. Validation nom du client et téléphone congolais ----------

@pytest.mark.parametrize(
    "nom_entree,nom_attendu",
    [
        ("Mireille Okemba", "Mireille Okemba"),
        ("  Élodie   François  ", "Élodie François"),
        ("Jean-Claude Ndinga", "Jean-Claude Ndinga"),
        ("Benoît D’Almeida", "Benoît D’Almeida"),
    ],
)
def test_validation_nom_client_valide(admin_user, espaces, nom_entree, nom_attendu):
    AccesEspace.objects.create(utilisateur=admin_user, espace=espaces["reception"], role="admin")
    cat = Categorie.objects.create(espace=espaces["reception"], nom="Standard", prix_nuit=25000)
    ch = Produit.objects.create(espace=espaces["reception"], categorie=cat, nom="Standard 101", prix=25000)
    client = client_session("admin", espace="reception")
    resp = client.post(
        "/api/espaces/reception/factures/",
        {"client": {"nom": nom_entree, "telephone": "066123456"}, "lignes": [{"produit": ch.pk, "quantite": 1}]},
        format="json",
        **headers(client),
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["nom"] == nom_attendu
    assert resp.json()["client"]["telephone"] == "066123456"


@pytest.mark.parametrize(
    "nom_invalide",
    ["Jean123", "12345", "Marie@Test", "Client_1", "Client!", "Jean$Dupont", "101 Standard"],
)
def test_validation_nom_client_invalide(admin_user, espaces, nom_invalide):
    AccesEspace.objects.create(utilisateur=admin_user, espace=espaces["reception"], role="admin")
    cat = Categorie.objects.create(espace=espaces["reception"], nom="Standard", prix_nuit=25000)
    ch = Produit.objects.create(espace=espaces["reception"], categorie=cat, nom="Standard 101", prix=25000)
    client = client_session("admin", espace="reception")
    resp = client.post(
        "/api/espaces/reception/factures/",
        {"client": {"nom": nom_invalide, "telephone": "066123456"}, "lignes": [{"produit": ch.pk, "quantite": 1}]},
        format="json",
        **headers(client),
    )
    assert resp.status_code == 400
    assert Facture.objects.count() == 0


@pytest.mark.parametrize(
    "tel_entree,tel_attendu",
    [
        ("066123456", "066123456"),
        ("056123456", "056123456"),
        ("046123456", "046123456"),
        ("06 612 34 56", "066123456"),
    ],
)
def test_validation_telephone_congolais_valide(admin_user, espaces, tel_entree, tel_attendu):
    AccesEspace.objects.create(utilisateur=admin_user, espace=espaces["reception"], role="admin")
    cat = Categorie.objects.create(espace=espaces["reception"], nom="Standard", prix_nuit=25000)
    ch = Produit.objects.create(espace=espaces["reception"], categorie=cat, nom="Standard 101", prix=25000)
    client = client_session("admin", espace="reception")
    resp = client.post(
        "/api/espaces/reception/factures/",
        {"client": {"nom": "Mireille Okemba", "telephone": tel_entree}, "lignes": [{"produit": ch.pk, "quantite": 1}]},
        format="json",
        **headers(client),
    )
    assert resp.status_code == 201
    assert resp.json()["client"]["telephone"] == tel_attendu


@pytest.mark.parametrize(
    "tel_invalide",
    [
        "076123456",
        "06123456",
        "0661234567",
        "06ABC3456",
        "06-612-3456",
        "+242066123456",
    ],
)
def test_validation_telephone_congolais_invalide(admin_user, espaces, tel_invalide):
    AccesEspace.objects.create(utilisateur=admin_user, espace=espaces["reception"], role="admin")
    cat = Categorie.objects.create(espace=espaces["reception"], nom="Standard", prix_nuit=25000)
    ch = Produit.objects.create(espace=espaces["reception"], categorie=cat, nom="Standard 101", prix=25000)
    client = client_session("admin", espace="reception")
    resp = client.post(
        "/api/espaces/reception/factures/",
        {"client": {"nom": "Mireille Okemba", "telephone": tel_invalide}, "lignes": [{"produit": ch.pk, "quantite": 1}]},
        format="json",
        **headers(client),
    )
    assert resp.status_code == 400
    assert Facture.objects.count() == 0


# ---------- 7. Page Direction : authentification et tableau de bord global ----------

@pytest.fixture
def directeur_user(espaces):
    user = Utilisateur.objects.create_user(
        username="directeur", password=MOT_DE_PASSE_FORT, nom_affiche="Directeur Test"
    )
    AccesEspace.objects.create(utilisateur=user, espace=espaces["terrasse"], role="directeur")
    return user


def test_direction_permissions_et_contrat_api(directeur_user, caissier_terrasse, gerant_terrasse, espaces):
    # Caissier et gérant refusés à la connexion direction (403)
    for username in ("caissier", "gerant"):
        anon = APIClient(enforce_csrf_checks=True)
        anon.get("/api/auth/csrf/")
        csrf = anon.cookies["csrftoken"].value
        r = anon.post(
            "/api/auth/connexion/",
            {"espace": "direction", "identifiant": username, "mot_de_passe": MOT_DE_PASSE_FORT},
            format="json",
            HTTP_X_CSRFTOKEN=csrf,
        )
        assert r.status_code == 403

    # Non authentifié -> 401
    assert APIClient().get("/api/direction/tableau-de-bord/").status_code == 401

    # Caissier et gérant déjà connectés sur un espace -> 403 sur /direction/tableau-de-bord/
    assert client_session("caissier", espace="terrasse").get("/api/direction/tableau-de-bord/").status_code == 403
    assert client_session("gerant", espace="terrasse").get("/api/direction/tableau-de-bord/").status_code == 403

    # Données réelles : 1 chambre facturée, 1 chambre inactive, 1 facture terrasse payée, 1 annulée
    cat_ch = Categorie.objects.create(espace=espaces["reception"], nom="Standard", prix_nuit=25000)
    ch1 = Produit.objects.create(espace=espaces["reception"], categorie=cat_ch, nom="Standard 101", prix=25000, actif=True)
    Produit.objects.create(espace=espaces["reception"], categorie=cat_ch, nom="Standard 102", prix=25000, actif=True)
    Produit.objects.create(espace=espaces["reception"], categorie=cat_ch, nom="Standard 103", prix=25000, actif=False)

    cat_t = Categorie.objects.create(espace=espaces["terrasse"], nom="Boissons")
    jus = Produit.objects.create(espace=espaces["terrasse"], categorie=cat_t, nom="Jus", prix=3000)

    g_client = client_session("gerant", espace="terrasse")
    f_ok = g_client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": jus.pk, "quantite": 2}]},
        format="json",
        **headers(g_client),
    )
    assert f_ok.status_code == 201
    f_ann = g_client.post(
        "/api/espaces/terrasse/factures/",
        {"lignes": [{"produit": jus.pk, "quantite": 5}]},
        format="json",
        **headers(g_client),
    )
    g_client.post(
        f"/api/espaces/terrasse/factures/{f_ann.json()['id']}/annuler/",
        {"raison": "Erreur"},
        format="json",
        **headers(g_client),
    )

    from apps.facturation.models import LigneFacture
    f_ch = Facture.objects.create(
        espace=espaces["reception"],
        numero="FAC-2026-9999",
        emise_par=directeur_user,
        client_nom="Client Test",
        client_telephone="066123456",
        total=50000,
    )
    LigneFacture.objects.create(
        facture=f_ch, produit=ch1, nom=ch1.nom, prix_unitaire=25000, quantite=2, total_ligne=50000
    )

    # Connexion directeur et vérification complète du contrat JSON
    d_client = client_session("directeur", espace="direction")
    resp = d_client.get("/api/direction/tableau-de-bord/?espace=tous&periode=jour")
    assert resp.status_code == 200
    data = resp.json()
    assert data["espace"] == "tous"
    assert data["periode"]["cle"] == "jour"
    assert data["ca"]["total"] == 56000
    assert data["factures"]["nombre"] == 2
    assert data["panier_moyen"]["valeur"] == 28000
    assert len(data["par_espace"]) == 3
    assert len(data["evolution"]) == 8
    assert data["stock"] == []
    assert data["occupation"] == {
        "disponibles": 1,
        "occupees": 1,
        "indisponibles": 1,
        "total": 3,
        "taux": 33,
    }

    # Filtrage sur terrasse : occupation = null, par_espace garde les 3 espaces
    r_ter = d_client.get("/api/direction/tableau-de-bord/?espace=terrasse&periode=semaine")
    assert r_ter.status_code == 200
    ter_data = r_ter.json()
    assert ter_data["ca"]["total"] == 6000
    assert ter_data["occupation"] is None
    assert len(ter_data["par_espace"]) == 3
    assert len(ter_data["evolution"]) == 7

    # Période personnalisée et validations d'erreurs (400)
    today_iso = timezone.localdate().isoformat()
    tomorrow_iso = (timezone.localdate() + timezone.timedelta(days=1)).isoformat()
    old_iso = (timezone.localdate() - timezone.timedelta(days=400)).isoformat()
    assert d_client.get(f"/api/direction/tableau-de-bord/?periode=personnalisee&du={today_iso}&au={today_iso}").status_code == 200
    assert d_client.get(f"/api/direction/tableau-de-bord/?periode=personnalisee&du={tomorrow_iso}&au={tomorrow_iso}").status_code == 400
    assert d_client.get(f"/api/direction/tableau-de-bord/?periode=personnalisee&du={today_iso}&au={old_iso}").status_code == 400
    assert d_client.get(f"/api/direction/tableau-de-bord/?periode=personnalisee&du={old_iso}&au={today_iso}").status_code == 400
    assert d_client.get("/api/direction/tableau-de-bord/?espace=inconnu").status_code == 400
    assert d_client.get("/api/direction/tableau-de-bord/?periode=inconnue").status_code == 400


def test_admin_creation_directeur_avec_espace_direction(admin_user, espaces):
    a_client = client_session("admin", admin=True)
    # Impossible d'affecter l'espace direction à un caissier
    bad_c = a_client.post(
        "/api/admin-api/utilisateurs/",
        {
            "nom": "Test Caissier",
            "identifiant": "test.caissier.dir",
            "role": "caissier",
            "espaces": ["direction"],
            "mot_de_passe": MOT_DE_PASSE_FORT,
        },
        format="json",
        **headers(a_client),
    )
    assert bad_c.status_code == 400

    # Impossible de créer un directeur sans cocher l'espace direction si espaces est fourni explicitement
    bad_d = a_client.post(
        "/api/admin-api/utilisateurs/",
        {
            "nom": "Directeur Sans Espace",
            "identifiant": "dir.sans.espace",
            "role": "directeur",
            "espaces": ["terrasse"],
            "mot_de_passe": MOT_DE_PASSE_FORT,
        },
        format="json",
        **headers(a_client),
    )
    assert bad_d.status_code == 400

    # Création valide d'un directeur avec l'espace direction
    ok = a_client.post(
        "/api/admin-api/utilisateurs/",
        {
            "nom": "Claire D.",
            "identifiant": "claire.dir",
            "role": "directeur",
            "espaces": ["direction"],
            "peut_annuler_factures": False,
            "mot_de_passe": MOT_DE_PASSE_FORT,
        },
        format="json",
        **headers(a_client),
    )
    assert ok.status_code == 201
    body = ok.json()
    assert body["role"] == "directeur"
    assert "direction" in body["espaces"]
    assert body["peut_annuler_factures"] is False

    # Le directeur créé peut se connecter à l'espace Direction et lire le tableau de bord
    d_client = client_session("claire.dir", espace="direction")
    assert d_client.get("/api/direction/tableau-de-bord/").status_code == 200

    # Sa session apparaît avec le rôle directeur et l'espace direction (issu de la base de données)
    sessions = a_client.get("/api/admin-api/sessions/").json()
    dir_sess = next(s for s in sessions if s["utilisateur"]["nom"] == "Claire D.")
    assert dir_sess["utilisateur"]["role"] == "directeur"
    assert dir_sess["espace"] == "direction"



