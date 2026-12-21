---
name: audit-authentification-jwt
description: Audit de l’authentification JWT du backend Espace Pro (SimpleJWT) — durées, rotation, liste noire, cookie refresh HttpOnly, CSRF des routes à cookie, verrouillage, énumération d’utilisateurs, stockage côté front. À utiliser pour auditer connexion, rafraîchissement, déconnexion et la consommation des jetons.
---

# Audit de l’authentification JWT

Référence : `SEC-01` à `SEC-09`, skill développeur `authentification-jwt` (conception attendue).

## 1. Points de contrôle (cocher avec preuve)
### Jetons
- [ ] `ACCESS_TOKEN_LIFETIME ≤ 15 min`, `REFRESH_TOKEN_LIFETIME ≤ 8 h` (D3).
- [ ] `ROTATE_REFRESH_TOKENS=True` et `BLACKLIST_AFTER_ROTATION=True`, app `token_blacklist` installée et migrée.
- [ ] `SIGNING_KEY` ≠ `SECRET_KEY`, ≥ 64 octets, lue dans l’environnement, absente du dépôt (`git log -S`).
- [ ] Algorithme fixé (`HS256` ou `RS256`) ; **`none` refusé** ; test avec un jeton dont l’en-tête `alg` est modifié → 401.
- [ ] Le JWT ne contient pas de droits, mot de passe, e-mail ni téléphone (payload : `user_id`, `exp`, `iat`, `jti`, `token_type`).
- [ ] Jeton signé avec une autre clé / expiré / altéré → 401.
### Cookie de refresh
- [ ] `HttpOnly`, `Secure` (hors dev), `SameSite=Strict`, `Path=/api/auth/`, `Max-Age` = durée du refresh.
- [ ] Le refresh n’apparaît **jamais** dans un corps JSON, un log, l’audit, une URL.
- [ ] `rafraichir/` et `deconnexion/` exigent `X-Requested-With` (403 sinon) — preuve par requête sans l’en-tête.
- [ ] Réutilisation d’un refresh déjà roté → 401 + révocation de tous les jetons de l’utilisateur + entrée d’audit.
- [ ] Déconnexion : refresh en liste noire + cookie effacé ; réutilisation → 401.
### Connexion
- [ ] Même message et même statut pour identifiant inconnu et mot de passe faux ; temps de réponse comparables (mesurer 20 essais chacun).
- [ ] Vérification de l’accès à l’espace demandé après authentification (403 sinon) ; compte `is_active=False` refusé.
- [ ] `django-axes` : 5 échecs → blocage 15 min par (identifiant, IP) ; réponse 429 en français ; compteur remis à zéro après succès.
- [ ] Throttle DRF sur la connexion (10/min/IP) ; test par rafale de 30 requêtes.
- [ ] Mots de passe : Argon2 ; validateurs actifs ; jamais journalisés ; pas de compte par défaut/`admin:admin` ; commande de démo générant des mots de passe aléatoires et refusant `DEBUG=False`.
- [ ] Après désactivation d’un utilisateur ou retrait d’accès, ses jetons cessent de fonctionner à la requête suivante (SEC-09).
### Consommation côté front (dépôt `espace-pro-react`)
- [ ] `src/services/http.js` : jeton d’accès **en mémoire** (aucun `localStorage`/`sessionStorage`/cookie lisible) — `grep -RIn "localStorage" src` ne doit montrer que des préférences d’interface (menu réduit).
- [ ] `credentials: "include"` uniquement vers l’API ; en-tête `X-Requested-With` envoyé ; un seul rafraîchissement simultané ; pas de boucle infinie de rafraîchissement.
- [ ] Aucun jeton dans l’URL, les logs console, les messages d’erreur affichés.
- [ ] Cookie `SameSite=Strict` compatible avec le déploiement : front et API **même site** (sous-chemin ou sous-domaine du même domaine) sinon la session se casse — le signaler plutôt que d’affaiblir le cookie.

## 2. Attaques à rejouer (scripts dans le rapport)
```bash
# 1. Énumération d’utilisateurs : comparer réponses et temps
for u in demo inconnu; do curl -s -o /dev/null -w "%{http_code} %{time_total}\n" -H 'Content-Type: application/json' \
  -H 'X-Requested-With: XMLHttpRequest' -d "{\"espace\":\"terrasse\",\"identifiant\":\"$u\",\"mot_de_passe\":\"x\"}" $API/auth/connexion/; done
# 2. Force brute : 10 essais rapides → attendre 429 avant le 6e
# 3. CSRF sur rafraichir : requête sans X-Requested-With, Origin tiers → 403
# 4. Jeton altéré : modifier le payload (user_id) sans re-signer → 401
# 5. Algorithme none : jeton non signé → 401
# 6. Réutilisation de refresh : 2 appels successifs avec le même cookie → 2e = 401 et familles révoquées
# 7. Accès après déconnexion : refresh inutilisable ; access valable jusqu’à expiration (≤ 10 min : accepté et documenté)
```

## 3. Constats typiques et gravité
| Constat | Gravité |
|---|---|
| Refresh dans le JSON ou `localStorage` | Élevée |
| Pas de rotation/liste noire | Élevée |
| Pas de verrouillage ni throttle sur la connexion | Élevée |
| Clé de signature = `SECRET_KEY` ou dans le dépôt | Critique si dans le dépôt, sinon Moyenne |
| `rafraichir/` sans garde CSRF | Élevée |
| Messages distincts inconnu/mauvais mot de passe | Moyenne |
| Access token > 1 h | Moyenne |
| Cookie sans `Secure` en production / sans `HttpOnly` | Élevée |
| Droits embarqués dans le JWT et jamais relus | Élevée |

## 4. Tests de non-régression à exiger
Un test par case cochée ci-dessus (voir `authentification-jwt` §8), exécutés dans `tests/securite/test_jwt.py`.
