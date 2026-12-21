---
name: authentification-jwt
description: Mise en œuvre et consommation de l’authentification JWT du backend Espace Pro (SimpleJWT) — jeton d’accès en mémoire côté front, refresh en cookie HttpOnly, rotation, liste noire, connexion par espace, déconnexion. À utiliser pour toute tâche touchant à la connexion, aux jetons ou aux cookies.
---

# Authentification JWT (SimpleJWT) — conception et consommation

## 1. Vue d’ensemble du flux (celui du front React déjà écrit)
```
1. POST /api/auth/connexion/ {espace, identifiant, mot_de_passe}
      ← 200 {access, utilisateur{id,nom,role}}  +  Set-Cookie: refresh=…; HttpOnly; Secure; SameSite=Strict; Path=/api/auth/
2. Requêtes métier : Authorization: Bearer <access>  (le front garde `access` EN MÉMOIRE uniquement)
3. access expiré (10 min) → 401 → le front appelle UNE fois POST /api/auth/rafraichir/ (cookie + X-Requested-With)
      ← 200 {access}  + nouveau cookie refresh (rotation)  → le front rejoue la requête
4. Rafraîchissement impossible → 401 → le front revient à la page de connexion
5. POST /api/auth/deconnexion/ → 204, refresh sur liste noire, cookie effacé
```
Le front n’utilise **pas** localStorage pour les jetons (XSS). Au rechargement de la page, le jeton d’accès disparaît ; une session peut être restaurée par un appel à `rafraichir/` (amélioration front possible).

## 2. Réglages SimpleJWT (`base.py`)
```python
from datetime import timedelta

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=10),
    "REFRESH_TOKEN_LIFETIME": timedelta(hours=8),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": env("JWT_SIGNING_KEY"),            # différente de SECRET_KEY
    "AUTH_HEADER_TYPES": ("Bearer",),
    "TOKEN_OBTAIN_SERIALIZER": "apps.comptes.serializers.ConnexionSerializer",
}
INSTALLED_APPS += ["rest_framework_simplejwt", "rest_framework_simplejwt.token_blacklist", "axes"]
AUTHENTICATION_BACKENDS = ["axes.backends.AxesStandaloneBackend", "django.contrib.auth.backends.ModelBackend"]
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = timedelta(minutes=15)
AXES_LOCKOUT_PARAMETERS = [["username", "ip_address"]]
AXES_RESET_ON_SUCCESS = True
```

## 3. Vue de connexion (patron)
```python
# apps/comptes/views.py
from django.contrib.auth import authenticate
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

COOKIE_REFRESH = "refresh"


def poser_cookie_refresh(reponse, refresh):
    reponse.set_cookie(COOKIE_REFRESH, str(refresh), max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
                       httponly=True, secure=not settings.DEBUG, samesite="Strict", path="/api/auth/")


class ConnexionView(APIView):
    permission_classes = [AllowAny]               # route publique : l’authentification se fait dans la vue
    authentication_classes = []
    throttle_classes = [ThrottleConnexion]

    def post(self, request):
        s = ConnexionEntreeSerializer(data=request.data); s.is_valid(raise_exception=True)
        d = s.validated_data
        utilisateur = authenticate(request, username=d["identifiant"], password=d["mot_de_passe"])   # axes intervient ici
        if utilisateur is None or not utilisateur.is_active:
            journaliser(Action.CONNEXION_ECHEC, identifiant_saisi=d["identifiant"], request=request)
            raise ErreurMetier("Identifiant ou mot de passe incorrect.", 401)
        acces = AccesEspace.objects.filter(utilisateur=utilisateur, actif=True, espace__actif=True, espace__slug=d["espace"]).select_related("espace").first()
        if acces is None:
            journaliser(Action.ACCES_REFUSE, acteur=utilisateur, request=request, details={"espace": d["espace"]})
            raise ErreurMetier("Vous n’avez pas accès à cet espace.", 403)
        refresh = RefreshToken.for_user(utilisateur)
        reponse = Response({"access": str(refresh.access_token),
                            "utilisateur": {"id": utilisateur.pk, "nom": utilisateur.nom_public, "role": acces.role}})
        poser_cookie_refresh(reponse, refresh)
        journaliser(Action.CONNEXION_OK, acteur=utilisateur, espace=acces.espace, request=request)
        return reponse
```
Points de vigilance : `ConnexionEntreeSerializer` renvoie « Saisissez votre identifiant et votre mot de passe. » si un champ manque ; ne **jamais** logger `request.data` ; appeler le hasher même si l’utilisateur n’existe pas (temps constant) — `authenticate` le fait par défaut avec Django.

## 4. Vue de rafraîchissement (cookie, rotation, détection de réutilisation)
```python
class RafraichirView(APIView):
    permission_classes = [AllowAny]               # authentifiée par le cookie refresh
    authentication_classes = []

    def post(self, request):
        exiger_en_tete_ajax(request)               # SEC-03 : X-Requested-With obligatoire, sinon 403
        brut = request.COOKIES.get(COOKIE_REFRESH)
        if not brut:
            raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        try:
            ancien = RefreshToken(brut)            # vérifie signature, expiration, liste noire
        except TokenError:
            journaliser(Action.ACCES_REFUSE, request=request, details={"motif": "refresh invalide ou réutilisé"})
            raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        utilisateur = User.objects.filter(pk=ancien["user_id"], is_active=True).first()
        if utilisateur is None:
            raise ErreurMetier("Session expirée. Reconnectez-vous.", 401)
        ancien.blacklist()                         # rotation : l’ancien ne sert plus
        nouveau = RefreshToken.for_user(utilisateur)
        reponse = Response({"access": str(nouveau.access_token)})
        poser_cookie_refresh(reponse, nouveau)
        return reponse
```
Réutilisation d’un refresh déjà en liste noire = vol probable → `OutstandingToken.objects.filter(user=…)` tous blacklistés + audit (SEC-04).

## 5. Déconnexion
Lire le cookie, `RefreshToken(brut).blacklist()` (ignorer `TokenError`), `reponse.delete_cookie("refresh", path="/api/auth/")`, 204, audit `deconnexion`.

## 6. Consommation côté front (à respecter pour tout contrat)
- En-têtes envoyés par le front sur **toutes** les requêtes : `Authorization: Bearer <access>` (si connecté), `X-Requested-With: XMLHttpRequest`, `Accept: application/json`, `credentials: "include"` ; `Idempotency-Key` sur la création de facture.
- Sur `401` : **un seul** rafraîchissement partagé entre les requêtes simultanées, puis rejeu unique. Les routes `/auth/*` ne déclenchent pas de rafraîchissement.
- CORS : `Access-Control-Allow-Credentials: true`, origine exacte, en-têtes autorisés listés (SEC-23). Cookie `SameSite=Strict` ⇒ front et API doivent être **même site** (ex. `app.exemple.com` et `api.exemple.com`) ; sinon utiliser un sous-chemin du même domaine via le reverse proxy (recommandé).
- Test manuel avec curl :
```bash
curl -i -c jar -H 'Content-Type: application/json' -H 'X-Requested-With: XMLHttpRequest' \
  -d '{"espace":"reception","identifiant":"demo","mot_de_passe":"…"}' https://api.exemple.com/api/auth/connexion/
curl -b jar -c jar -X POST -H 'X-Requested-With: XMLHttpRequest' https://api.exemple.com/api/auth/rafraichir/
```

## 7. Pièges
- Mettre `access` dans un cookie ou localStorage : **non** (le cookie est réservé au refresh).
- Durée d’accès longue « pour la confort » : non, 10 min (le rafraîchissement est transparent).
- Oublier `BLACKLIST_AFTER_ROTATION` : un refresh volé reste valable.
- Autoriser `rafraichir/` sans `X-Requested-With` : CSRF possible malgré `SameSite` sur certains navigateurs/sous-domaines.
- Embarquer des droits dans le JWT : non ; les rôles se relisent en base à chaque requête (SEC-09).
- Comparer des jetons ou mots de passe avec `==` : utiliser `hmac.compare_digest` si besoin.

## 8. Tests obligatoires (`apps/comptes/tests/test_jwt.py`)
Connexion ok/mauvais mot de passe (même message) · espace non autorisé 403 · cookie `HttpOnly/Secure/SameSite=Strict/Path` · `refresh` absent du JSON · rafraîchissement ok + ancien refresh refusé ·
réutilisation ⇒ famille révoquée · sans en-tête `X-Requested-With` ⇒ 403 · access expiré ⇒ 401 (`freezegun`) · utilisateur désactivé ⇒ 401 ·
déconnexion ⇒ refresh inutilisable · verrouillage axes après 5 échecs (429) · aucun mot de passe/jeton dans `JournalAudit.details` ni dans les logs.
