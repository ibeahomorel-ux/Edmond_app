---
name: audit-autorisations-idor
description: Audit des autorisations du backend Espace Pro — droits par rôle (caissier, gérant, admin) et par espace, IDOR/BOLA sur les factures et le catalogue, mass assignment, exposition de propriétés, énumération d’identifiants. À utiliser pour vérifier qu’aucun utilisateur n’accède à ce qui ne lui est pas destiné.
---

# Audit des autorisations (BOLA/IDOR, rôles, propriétés)

Référence : `SEC-10` à `SEC-14`, `04-REGLES-METIER.md` §1 (matrice des droits).

## 1. Jeu de données d’attaque
Créer (factories) : 2 espaces (`terrasse`, `reception`), utilisateurs `caissier_t`, `gerant_t`, `admin_t`, `caissier_r`, un utilisateur **sans** accès, un utilisateur **désactivé** ; des factures dans chaque espace, dont certaines émises par d’autres caissiers.

## 2. Matrice à exécuter (routes × identités)
Pour **chaque** route de `03-CONTRAT-API.md`, appeler avec : sans jeton · jeton falsifié · sans accès · désactivé · caissier de l’autre espace · caissier · gérant · admin. Résultats attendus :

| Route | anonyme | sans accès à l’espace | caissier | gérant/admin |
|---|---|---|---|---|
| `GET /espaces/{slug}/produits/` | 401 | 404 | 200 | 200 |
| `GET /espaces/{slug}/factures/` | 401 | 404 | 200 (ses factures) | 200 (toutes) |
| `GET /espaces/{slug}/factures/{id}/` | 401 | 404 | 200 si la sienne, sinon 404 | 200 |
| `POST /espaces/{slug}/factures/` | 401 | 404 | 201 | 201 |
| `POST …/factures/{id}/annuler/` | 401 | 404 | **403** | 200 |
| `GET …/tableau-de-bord/` (+ `evolution/`) | 401 | 404 | **403** | 200 |
| `GET /etablissement/`, `/espaces/` | 200 | 200 | 200 | 200 |
Tout écart est un constat (lecture inter-espace = **Critique**, rôle insuffisant accepté = **Élevée**).

## 3. IDOR / BOLA : attaques à tenter
1. **Identifiant d’une autre espace** : `GET /api/espaces/terrasse/factures/<id d’une facture de la réception>/` avec un jeton de la terrasse → doit être 404 (pas 403, pas 200).
2. **Changer le slug** : utiliser un jeton de la terrasse sur `/api/espaces/reception/...` → 404.
3. **Produit d’un autre espace dans une facture** : `POST …/terrasse/factures/` avec `produit` = id d’une chambre → 400 « Produit inconnu ou indisponible. ».
4. **Annuler la facture d’un autre espace** via `…/terrasse/factures/<id réception>/annuler/` → 404 et facture inchangée.
5. **Énumération** : identifiants séquentiels (483, 484…) → le comportement hors portée est identique à « n’existe pas » (404, même corps, même durée).
6. **Caissier lisant la facture d’un collègue du même espace** → 200 (décision D2) ; facture d’un autre espace → 404.
7. **Accès retiré en cours de session** : retirer `AccesEspace`, rejouer un `access` encore valide → 404 immédiat.

## 4. Mass assignment / propriétés
- `POST …/factures/` avec `{"total":1,"numero":"FAC-2026-0001","statut":"annulee","emise_par":1,"date_iso":"2000-01-01","serveur":"x","lignes":[{"produit":1,"quantite":1,"prix":1}]}` → 400 (champs non autorisés) ; en base : total/numéro/date/statut calculés par le serveur.
- `POST …/annuler/` avec `{"raison":"x","statut":"payee","annulee_par":2}` → 400.
- Les serializers de sortie : pas d’`adresse_ip`, d’identifiants internes superflus, d’e-mail, de hash ; le caissier ne voit pas `annulee_par`.
- Aucune route d’écriture non prévue : `PUT/PATCH/DELETE` sur factures, produits, espaces → 405.

## 5. Lecture du code (grep ciblé)
```bash
grep -RInE "objects\.(get|filter)\(pk=|objects\.get\(id=" apps | grep -v "espace"     # accès sans portée
grep -RIn "permission_classes" apps                                                    # chaque vue a une valeur explicite
grep -RInE "fields *= *\"__all__\"|exclude *=" apps                                    # serializers trop ouverts
grep -RInE "\.update\(|\.delete\(|bulk_update|bulk_create" apps/facturation            # immuabilité des factures
```
Vérifier que `EspaceScopedMixin` est dans **toutes** les vues sous `/espaces/<slug>/` et que `initial()` s’exécute avant les permissions de rôle.

## 6. Constats typiques
| Constat | Gravité |
|---|---|
| Lecture/écriture de factures d’un autre espace | Critique |
| Total/prix/numéro/statut acceptés du client | Critique |
| Annulation par un caissier | Élevée |
| Tableau de bord visible d’un caissier / d’un autre espace | Élevée |
| 403 au lieu de 404 révélant l’existence d’un objet d’un autre espace | Moyenne |
| Serializer exposant des champs internes | Moyenne |
| Route d’écriture non prévue accessible | Élevée |

## 7. Tests de non-régression
`tests/securite/test_autorisations.py` : la matrice §2 en `parametrize` + un test par attaque du §3 et §4. Aucune correction de faille n’est acceptée sans le test correspondant.
