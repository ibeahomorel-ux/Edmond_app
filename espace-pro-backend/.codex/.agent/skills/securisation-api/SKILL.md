---
name: securisation-api
description: Sécurisation des API REST du backend Espace Pro — autorisations par rôle et par espace (anti-IDOR), validation stricte, limitation de débit, durcissement de la configuration Django, journal d’audit. À utiliser sur toute route, vue, serializer ou réglage.
---

# Sécuriser une API Django REST

Référence : `docs/05-SECURITE.md` (exigences `SEC-xx`). Ce skill donne les **patrons de code** à appliquer.

## 1. Autorisation en deux niveaux (toujours les deux)
**Niveau objet (espace)** — `EspaceScopedMixin` (voir `architecture-api-rest`) : l’espace est résolu via les accès de l’utilisateur, sinon 404. Ensuite **tout** queryset est filtré :
```python
# BON
Facture.objects.filter(espace=self.espace, pk=pk)
# MAUVAIS (IDOR) — ne jamais faire :
Facture.objects.get(pk=pk)
```
**Niveau fonction (rôle)** — permissions dédiées :
```python
# apps/core/permissions.py
from rest_framework.permissions import BasePermission


class EstGerantOuAdmin(BasePermission):
    message = "Action réservée au gérant."

    def has_permission(self, request, view):
        return getattr(view, "role", None) in {"gerant", "admin"}
```
Dans la vue : `permission_classes = [IsAuthenticated, EstGerantOuAdmin]`. **Attention à l’ordre** : `initial()` du mixin résout `self.role` *avant* l’appel des permissions ; vérifier par test que la permission voit bien le rôle.
Un caissier voit toutes les factures des espaces auxquels il a accès (décision D2) ; jamais celles d’un autre espace (404).

## 2. Entrées : valider strictement
```python
class LigneCreationSerializer(StrictSerializerMixin, serializers.Serializer):
    produit = serializers.IntegerField(min_value=1)
    quantite = serializers.IntegerField(min_value=1, max_value=99)

class ClientSerializer(StrictSerializerMixin, serializers.Serializer):
    nom = serializers.CharField(max_length=80, allow_blank=True, trim_whitespace=True, required=False, default="")
    telephone = serializers.RegexField(r"^[0-9 +\-]{0,30}$", allow_blank=True, required=False, default="")

class FactureCreationSerializer(StrictSerializerMixin, serializers.Serializer):
    client = ClientSerializer(required=False, default=dict)
    lignes = LigneCreationSerializer(many=True, allow_empty=False, max_length=50)

    def validate_lignes(self, lignes):
        ids = [l["produit"] for l in lignes]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError("Un produit ne peut apparaître qu’une seule fois.")
        return lignes
```
Les règles qui dépendent de l’espace (téléphone ≥ 8 chiffres pour `chambres`) vont dans le **service** (ou `validate()` avec l’espace passé dans `context`).
Limite du corps : `DATA_UPLOAD_MAX_MEMORY_SIZE = 100_000`.

## 3. Ne jamais exposer plus que nécessaire
- Serializers de sortie sans `emise_par` complet, sans identifiants internes inutiles, sans `adresse_ip`.
- Le caissier ne voit pas `annulee_par` ; le gérant oui (nom public uniquement).
- Messages d’erreur génériques pour l’authentification ; 404 plutôt que 403 pour un objet d’un autre espace.

## 4. Limitation de débit
```python
# apps/core/throttles.py
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle

class ThrottleConnexion(ScopedRateThrottle):
    scope = "connexion"          # 10/min par IP (clé = IP pour les anonymes)

class ThrottleCreationFacture(UserRateThrottle):
    scope = "creation_facture"   # 60/min par utilisateur
```
`django-axes` en plus pour le verrouillage par (identifiant, IP). Derrière un proxy : configurer `NUM_PROXIES` ou `X-Forwarded-For` de confiance, sinon l’IP est falsifiable.

## 5. Intégrité des écritures
```python
from django.db import transaction

@transaction.atomic
def annuler_facture(*, utilisateur, espace, facture_id, raison):
    facture = Facture.objects.select_for_update().filter(espace=espace, pk=facture_id).first()
    if facture is None:
        raise ErreurMetier("Ressource introuvable.", 404)
    if facture.statut == Facture.Statut.ANNULEE:
        raise ErreurMetier("Cette facture est déjà annulée.", 409)
    raison = " ".join(raison.split())
    if not raison:
        raise ErreurMetier("La raison de l’annulation est obligatoire.", 400)
    facture.statut, facture.annulee_le = Facture.Statut.ANNULEE, timezone.now()
    facture.annulee_par, facture.annulation_raison = utilisateur, raison[:120]
    facture.save(_annulation=True)
    journaliser(Action.FACTURE_ANNULEE, utilisateur, espace, objet=facture, details={"raison": raison})
    return facture
```

## 6. Journal d’audit (`apps/audit/services.py`)
```python
def journaliser(action, acteur=None, espace=None, objet=None, details=None, request=None, identifiant_saisi=""):
    JournalAudit.objects.create(
        action=action, acteur=acteur if getattr(acteur, "pk", None) else None, espace=espace,
        identifiant_saisi=identifiant_saisi[:150], objet_type=type(objet).__name__ if objet else "",
        objet_id=str(objet.pk) if objet else "", details=_nettoyer(details or {}),
        adresse_ip=_ip(request) if request else None)
```
`_nettoyer` retire toute clé `mot_de_passe`, `password`, `token`, `access`, `refresh` et masque les téléphones.

## 7. Réglages de production (extrait `prod.py`)
```python
DEBUG = False
SECURE_SSL_REDIRECT = True
SECURE_HSTS_SECONDS = 31_536_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS")      # jamais CORS_ALLOW_ALL_ORIGINS
CORS_ALLOW_HEADERS = ["authorization", "content-type", "idempotency-key", "x-requested-with"]
```
Refuser de démarrer si `SECRET_KEY`/`JWT_SIGNING_KEY` manquent ou valent la valeur d’exemple.

## 8. Checklist sécurité par route
- [ ] `permission_classes` explicite ; `AllowAny` seulement pour les 4 routes publiques, commenté
- [ ] Portée d’espace (404 hors espace) + rôle (403)
- [ ] Serializer strict, bornes, pas de champ sensible calculé par le client
- [ ] Écriture atomique + verrou + audit
- [ ] Throttling adapté
- [ ] Aucun secret/PII dans les logs ni dans les réponses d’erreur
- [ ] Tests négatifs : sans jeton, mauvais rôle, autre espace, entrées malveillantes (`<script>`, `' OR 1=1`, 10 000 caractères, nombres négatifs, chaînes à la place d’entiers)
