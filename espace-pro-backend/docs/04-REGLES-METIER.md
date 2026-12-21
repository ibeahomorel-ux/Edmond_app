# 04 — Règles métier

## 1. Rôles et permissions
Le rôle est porté par `AccesEspace` (par espace). Un utilisateur sans `AccesEspace` actif sur l’espace n’y voit **rien** (réponse 404, pas 403, pour ne pas révéler l’existence).

| Action | caissier | gerant | admin |
|---|:-:|:-:|:-:|
| Lire établissement, liste des espaces (public) | ✔ | ✔ | ✔ |
| Lire le catalogue de l’espace | ✔ | ✔ | ✔ |
| Créer une facture | ✔ | ✔ | ✔ |
| Lister / lire les factures de l’espace | ✔ toutes (décision D2) | ✔ toutes | ✔ toutes |
| Annuler une facture | ✘ (403) | ✔ | ✔ |
| Voir le tableau de bord | ✘ (403) | ✔ | ✔ |
| Gérer catalogue, comptes, établissement | ✘ | ✘ | ✔ (via l’admin Django, jamais via l’API) |

Le front affiche aujourd’hui les trois vues à tout le monde : en cas de `403`, il affichera le message d’erreur renvoyé (prévoir `{ "erreur": "Action réservée au gérant." }`).

## 2. Connexion
1. Entrées : `espace` (slug), `identifiant`, `mot_de_passe`.
2. Verrouillage : `django-axes` (5 échecs par couple identifiant+IP → 15 min). Message identique pour « identifiant inconnu » et « mot de passe faux ».
3. Après authentification : vérifier `AccesEspace(utilisateur, espace, actif=True)` et `espace.actif`. Sinon `403`.
4. Réponse : `access` + `utilisateur {id, nom (nom_public), role (pour cet espace)}` ; cookie `refresh` (HttpOnly).
5. Écrire `JournalAudit` (succès **et** échec, sans le mot de passe).
6. Le jeton d’accès contient : `user_id`, `exp`, `jti`. Les droits par espace sont relus en base à chaque requête (un accès retiré prend effet immédiatement).

## 3. Création d’une facture — algorithme obligatoire
`POST /espaces/{slug}/factures/` dans `services.creer_facture(utilisateur, espace, donnees, cle_idempotence)`, **une seule transaction `atomic`** :

1. Si `Idempotency-Key` fournie et déjà utilisée par cet utilisateur → renvoyer la facture existante (HTTP 200).
2. Valider : au moins 1 ligne, ≤ 50 lignes, `quantite` entier 1..99, pas de produit en double (fusionner ou refuser : **refuser** avec message).
3. Charger les produits `Produit.objects.filter(espace=espace, actif=True, id__in=ids)` : tout id absent → 400 « Produit inconnu ou indisponible. ».
4. Si `espace.type == "chambres"` : `client.nom` obligatoire (≤ 80 car.), `client.telephone` ≥ 8 chiffres (normaliser : garder chiffres, espaces, `+`, tirets ; ≤ 30 car.). Sinon, `client_nom = "Client passage"` si vide.
5. Calculer chaque `total_ligne = prix_unitaire × quantite` (prix lus **en base**, jamais ceux du client) et `total = somme`.
6. Numéro : `SequenceFacture.objects.select_for_update().get_or_create(annee=année_locale)` → `dernier_numero += 1` → `FAC-{annee}-{numero:04d}`.
7. Créer `Facture` + `LigneFacture` (nom et prix copiés), `emise_par = utilisateur`, `emise_le = maintenant (serveur)`.
8. Enregistrer `CleIdempotence`, écrire `JournalAudit(facture_creee)`.
9. Répondre 201 avec la facture complète (même JSON que le détail).

Interdits : accepter `total`, `prix`, `numero`, `date`, `statut`, `serveur` envoyés par le client (les ignorer ou 400 s’ils sont présents).

## 4. Annulation
`POST /espaces/{slug}/factures/{id}/annuler/` `{ "raison": "…" }`, transaction atomique avec `select_for_update()` sur la facture :
- facture introuvable **dans cet espace** → 404 ; déjà annulée → 409 ; raison vide/espaces seuls → 400 ; raison > 120 car. → 400.
- Mettre `statut=annulee`, `annulee_le`, `annulee_par`, `annulation_raison` (texte nettoyé, sans HTML), `JournalAudit(facture_annulee)`.
- Une annulation est **définitive** (pas de « réactivation » dans le MVP).
- Les factures annulées sont **exclues** de tous les calculs du tableau de bord.

## 5. Liste des factures
- Filtre `q` : le numéro contient `q` (insensible à la casse, ignorer un `#` initial) ; `date=all|today|yesterday` (jour local Africa/Brazzaville) ; `page`, `taille` (défaut 10, max 50).
- Tri : `-emise_le`. Réponse sans lignes (voir contrat).
- Pagination personnalisée renvoyant `count`, `page`, `pages`, `results`.

## 6. Catalogue
- `produits/` renvoie uniquement les produits `actif=True` de l’espace ; `categorie` filtre par **nom** de catégorie ; `q` filtre `nom__icontains` ; tri `ordre, nom` ; défaut `taille=6`, max 50.
- `espaces/` renvoie les espaces actifs triés par `ordre`, avec `categories` = noms des catégories (ordre), **sans** « Tous ».

## 6 bis. Déconnexion
- `POST /auth/deconnexion/` ne dépend pas du jeton d'accès : elle utilise le cookie `refresh` et exige `X-Requested-With: XMLHttpRequest`.
- Si le refresh est valide, il est placé sur liste noire. S'il est absent, expiré ou invalide, la réponse reste `204` et le cookie est supprimé : la déconnexion doit toujours pouvoir nettoyer le navigateur.
- La protection CSRF est assurée par l'en-tête non-simple, le cookie `SameSite=Strict` et le contrôle d'origine pour les requêtes à cookie.

## 7. Tableau de bord (agrégations SQL, jamais de boucle Python sur les factures)
Toutes les périodes sont calculées dans le fuseau `Africa/Brazzaville` ; seules les factures `statut=payee` de l’espace comptent.

**KPI** (aujourd’hui comparé à hier) :
| cle | valeur | libellé espace `produits` | libellé espace `chambres` |
|---|---|---|---|
| `chiffre_affaires` | somme `total` du jour | « Chiffre d’affaires » | « Chiffre d’affaires » |
| `ventes` | nombre de factures du jour | « Nombre de ventes », unité « ventes » | « Réservations », unité « réservations » |
| `quantite` | somme `quantite` des lignes du jour | « Quantité vendue », unité « produits » | « Nuitées vendues », unité « nuitées » |

`variation` = `(aujourd’hui − hier) / hier × 100` arrondi à 0,1 ; `0` si hier = 0. `serie` = la valeur de chacun des 7 derniers jours (aujourd’hui en dernier).
Icônes : `wallet`, `cart`, `package`. `comparaison` = « vs hier ».

**Top** (`top`) : sur les 30 derniers jours, 5 lignes max, groupé par `LigneFacture.nom`, tri par `quantite` décroissante ;
`pourcentage` = `quantite / quantite du premier × 100` (arrondi, le premier = 100). Titre : « Produits les plus vendus » (`produits`) ou « Chambres les plus réservées » (`chambres`) ; `unite` : « vendus » / « nuits ».

**Répartition** (`repartition`) : chiffre d’affaires du **jour** par catégorie du produit (4 catégories max ; au-delà, regrouper en « Autres »), `pourcentage` entier dont la somme fait 100 (méthode du plus fort reste), `montant` = somme réelle.

**Évolution** (`evolution?periode=`) : `jour` = 7 derniers jours (aujourd’hui inclus) · `semaine` = 6 dernières semaines ISO · `mois` = 6 derniers mois (le dernier est « en cours »).
Les périodes sans vente doivent apparaître avec `valeur: 0`. `variation` = texte `+11,2%` : période courante vs période précédente de même longueur. `periode_libelle` : « 7 derniers jours (14 – 20 déc.) », « 6 dernières semaines », « 6 derniers mois ».
Libellés des points : `jour` → « Lun » / « Lun. 14 déc. » ; `semaine` → « S51 » / « Semaine 51 » ; `mois` → « Déc. » / « Décembre (en cours) ».
Utiliser `TruncDay/TruncWeek/TruncMonth(tzinfo=…)`, `Sum`, `Count`, et mettre en cache (60 s) par espace.

## 8. Messages d’erreur utilisateur (français, tels qu’affichés par le front)
Identifiants : « Identifiant ou mot de passe incorrect. » · « Trop de tentatives. Réessayez dans 15 minutes. » · « Vous n’avez pas accès à cet espace. »
Facture : « La facture est vide. » · « Le nom du client est obligatoire. » · « Numéro de téléphone invalide. » · « Produit inconnu ou indisponible. » · « Quantité invalide. »
Annulation : « La raison de l’annulation est obligatoire. » · « Cette facture est déjà annulée. » · « Action réservée au gérant. »
Générique : « Ressource introuvable. » · « Erreur du serveur. Réessayez dans un instant. » (jamais de trace technique).
