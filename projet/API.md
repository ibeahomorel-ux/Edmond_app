# Contrat d’API – Espace Pro (front React ⇄ backend Django)

Ce document liste **les données qui doivent venir du backend**, les routes à créer, et le JSON attendu pour chacune.
Le front est déjà prêt à les recevoir : `src/services/http.js` (transport), `src/services/mappers.js` (JSON → modèle de l’interface)
et `src/services/api.js` (fonctions appelées par les composants).
Le mode démo (`src/services/demo/demoServer.js`) répond aux **mêmes routes avec les mêmes JSON** : c’est un exemple exécutable du contrat.

## 1. Qui gère quoi ?

### Données fournies par le backend
| Donnée | Où elle s’affiche | Route |
|---|---|---|
| Nom, slogan, adresse, ville, téléphone de l’établissement | en-tête du ticket, barre du haut, aperçu de facture, titres SEO | `GET /etablissement/` |
| Liste des espaces de travail (Réception, Lounge-Bar, Terrasse…) : nom, type, texte, icône, catégories | cartes de l’accueil, onglets de catégories, libellés (chambres/produits, Nuits/Qté) | `GET /espaces/` |
| Compte utilisateur + droit d’accès à l’espace | page de connexion, déconnexion, session expirée | `POST /auth/connexion/`, `POST /auth/deconnexion/` |
| Catalogue (produits ou chambres) : id, nom, prix, catégorie | grille de 6 cartes, recherche, pagination | `GET /espaces/{slug}/produits/` |
| Création de la facture : **numéro, date/heure, total** attribués par le serveur ; enregistrement | bouton « Imprimer la facture » → ticket | `POST /espaces/{slug}/factures/` |
| Liste des factures (numéro, date, total, statut) avec recherche, filtre de date, pagination | Historique (liste) | `GET /espaces/{slug}/factures/` |
| Détail d’une facture (client, serveur, lignes, annulation) | Historique (panneau de droite) | `GET /espaces/{slug}/factures/{id}/` |
| Annulation d’une facture + raison | bouton « Annuler la facture » | `POST /espaces/{slug}/factures/{id}/annuler/` |
| Indicateurs (CA, ventes, quantités) + variation + mini-courbe | Tableau de bord (cartes du haut) | `GET /espaces/{slug}/tableau-de-bord/` |
| Top produits / chambres, répartition des ventes | Tableau de bord (bas) | idem |
| Courbe du chiffre d’affaires par jour / semaine / mois | Tableau de bord (graphique) | `GET /espaces/{slug}/tableau-de-bord/evolution/?periode=` |

### Géré uniquement par le front (aucune route)
Vue active (Facturation / Tableau de bord / Historique) · panier en cours avant enregistrement (+ / − / suppression, total d’aperçu) ·
champs saisis (recherche, filtre, nom/téléphone du client avant envoi) · page courante · barre latérale réduite (mémorisée localement) ·
ouverture des fenêtres · icônes des produits (associées au nom) · mise en page du ticket 80 mm · animations · date et heure affichées dans la barre du haut ·
libellés déduits du type d’espace · validation de confort (le serveur **doit** revalider).

## 2. Conventions générales
- Préfixe : `/api` (configurable avec `VITE_API_URL`). Toutes les routes ci-dessous sont relatives à ce préfixe. Format : JSON, UTF-8.
- Clés en français, `snake_case`. Dates en ISO 8601 avec fuseau (ex. `2026-12-20T16:44:00+01:00`, fuseau Africa/Brazzaville).
- Montants en FCFA, **entiers** (ou chaînes décimales type `"25000.00"` : le front les convertit).
- Pagination : `{ "count": 249, "page": 1, "pages": 25, "results": [...] }`. Si `page`/`pages` manquent (pagination DRF standard `count/next/previous/results`), le front les déduit de `count` et du `taille` demandé.
- Erreurs : statut HTTP adapté + `{ "erreur": "Message affichable" }`. Les formats DRF `{ "detail": "..." }` et `{ "champ": ["message"] }` sont aussi compris.
  `401` ⇒ le front revient automatiquement à la page de connexion.
- `{slug}` = identifiant d’URL de l’espace (`reception`, `lounge-bar`, `terrasse`). Le backend doit vérifier que l’utilisateur a le droit d’accéder à cet espace.

## 3. Routes et JSON

### GET `/etablissement/` (public)
```json
{ "nom": "Hôtel Edmond", "slogan": "Service d’exception", "adresse": "Brazzaville, Congo", "ville": "Brazzaville", "telephone": "+242 06 000 00 00" }
```

### GET `/espaces/` (public — sert à l’accueil avant connexion)
`type` : `"chambres"` (les « produits » sont des chambres, nom + téléphone du client obligatoires) ou `"produits"`.
`icone` : `"reception"`, `"lounge"` ou `"terrasse"` (autre valeur = icône générique). `categories` : onglets, sans « Tous » (ajouté par le front).
```json
[
  { "slug": "reception", "nom": "Réception", "nom_court": "réception", "titre": "Espace réception", "icone": "reception",
    "type": "chambres", "description": "Facturez les chambres Standard, Confort, Suite et VIP.",
    "categories": ["Standard", "Confort", "Suite", "VIP"] },
  { "slug": "terrasse", "nom": "Terrasse", "nom_court": "terrasse", "titre": "Espace terrasse", "icone": "terrasse",
    "type": "produits", "description": "Encaissez les boissons, plats et desserts servis en terrasse.",
    "categories": ["Boissons", "Plats", "Desserts", "Autres"] }
]
```

### Authentification JWT (djangorestframework-simplejwt)
- Le **jeton d’accès** (`access`, courte durée) est renvoyé dans le JSON ; le front le garde **en mémoire** et l’envoie dans `Authorization: Bearer <access>`.
- Le **jeton de rafraîchissement** (`refresh`) n’est **jamais** dans le JSON : le backend le pose dans un cookie **HttpOnly, Secure, SameSite=Strict**, limité au chemin `/api/auth/`.
- Toutes les requêtes du front portent `X-Requested-With: XMLHttpRequest` (exigé sur `rafraichir` et `deconnexion`, protection CSRF des routes à cookie).
- Sur `401` d’une route métier, le front appelle **une fois** `POST /auth/rafraichir/` puis rejoue la requête ; si le rafraîchissement échoue, retour à la page de connexion.

### POST `/auth/connexion/` (public, limité en débit)
Requête : `{ "espace": "reception", "identifiant": "caissier1", "mot_de_passe": "••••" }`
Réponse 200 : `{ "access": "<jwt>", "utilisateur": { "id": 7, "nom": "Christian M.", "role": "caissier" } }` + `Set-Cookie: refresh=...; HttpOnly; Secure; SameSite=Strict; Path=/api/auth/`.
`espace` vaut `reception`, `lounge-bar`, `terrasse` ou **`direction`** (carte « Direction » de l’accueil : seul un compte `directeur` est accepté, rôle renvoyé `"directeur"`).
Erreurs : `400 { "erreur": "Saisissez votre identifiant et votre mot de passe." }`, `401 { "erreur": "Identifiant ou mot de passe incorrect." }` (même message que l’identifiant existe ou non),
`403 { "erreur": "Vous n’avez pas accès à cet espace." }`, `429 { "erreur": "Trop de tentatives. Réessayez dans 15 minutes." }`.

### POST `/auth/rafraichir/` (cookie `refresh`, en-tête `X-Requested-With` obligatoire)
Réponse 200 : `{ "access": "<nouveau jwt>" }` + nouveau cookie `refresh` (rotation : l’ancien est invalidé). `401` si absent, expiré ou déjà utilisé.

### POST `/auth/deconnexion/` → `204`
Met le jeton de rafraîchissement sur liste noire et efface le cookie.

### GET `/espaces/{slug}/produits/?categorie=&q=&page=1&taille=6`
`categorie` absent = toutes ; `q` = recherche dans le nom (insensible à la casse) ; le front demande **6** éléments par page.
```json
{ "count": 24, "page": 1, "pages": 4,
  "results": [ { "id": 1000, "nom": "Standard 101", "prix": 25000, "categorie": "Standard" } ] }
```

### GET `/espaces/{slug}/factures/?q=&date=all|today|yesterday&page=1&taille=10`
`q` = fragment du numéro. Tri : plus récentes d’abord. La liste n’a **pas** les lignes.
```json
{ "count": 249, "page": 1, "pages": 25,
  "results": [ { "id": 483, "numero": "FAC-2026-0483", "date_iso": "2026-12-20T16:44:00+01:00", "total": 75000, "statut": "payee" } ] }
```
`statut` : `"payee"` ou `"annulee"`.

### GET `/espaces/{slug}/factures/{id}/` — détail complet (même objet renvoyé par la création et l’annulation)
```json
{ "id": 483, "numero": "FAC-2026-0483", "date_iso": "2026-12-20T16:44:00+01:00", "statut": "payee",
  "client": { "nom": "Jean Test", "telephone": "06 123 45 67 8" },
  "serveur": "Christian M.",
  "lignes": [ { "nom": "Standard 101", "quantite": 2, "prix": 25000 }, { "nom": "Standard 102", "quantite": 1, "prix": 25000 } ],
  "total": 75000, "annulation": null }
```
Annulée : `"statut": "annulee", "annulation": { "raison": "Erreur sur le prix", "date_iso": "2026-12-20T17:02:00+01:00" }`.
Pas de `table` ni de `mode_reglement` (décision D5). Pour une vente au comptoir `client.nom` peut être `"Client passage"` ou vide (le front affiche « Client passage »).

### POST `/espaces/{slug}/factures/` — création (clic sur « Imprimer la facture »)
```json
{ "client": { "nom": "Jean Test", "telephone": "06 123 45 67 8" },
  "lignes": [ { "produit": 1000, "quantite": 2 }, { "produit": 1001, "quantite": 1 } ] }
```
En-tête **`Idempotency-Key: <uuid>`** envoyé par le front : si la même clé est rejouée, le backend renvoie la facture déjà créée (statut 200) sans en créer une seconde.
Le backend **recalcule** prix et total d’après les produits, attribue `numero` et `date_iso`, et renvoie la facture complète (201 + objet du détail ci-dessus).
Règles à faire respecter côté serveur : lignes non vides, quantités ≥ 1, produits appartenant à l’espace ; pour `type: "chambres"` : nom du client obligatoire et téléphone d’au moins 8 chiffres.
Pour les espaces « produits », `client` peut être vide.

### POST `/espaces/{slug}/factures/{id}/annuler/`
Requête : `{ "raison": "Erreur sur le prix" }` (obligatoire, ≤ 120 caractères). Réponse : la facture complète, `statut: "annulee"`.
Erreurs : `409 { "erreur": "Cette facture est déjà annulée." }`, `400` si la raison est vide.

### GET `/espaces/{slug}/tableau-de-bord/`
`variation` = pourcentage signé (12.4 = +12,4 %). `icone` : `wallet`, `cart` ou `package`. `serie` : 7 valeurs pour la mini-courbe.
```json
{ "kpis": [
    { "cle": "chiffre_affaires", "icone": "wallet",  "libelle": "Chiffre d’affaires", "valeur": 1485000, "unite": "FCFA",   "variation": 12.4, "comparaison": "vs hier", "serie": [3,5,4,6,5,7,8] },
    { "cle": "ventes",           "icone": "cart",    "libelle": "Nombre de ventes",   "valeur": 142,     "unite": "ventes", "variation": 8.2,  "comparaison": "vs hier", "serie": [4,3,5,4,6,5,7] },
    { "cle": "quantite",         "icone": "package", "libelle": "Quantité vendue",    "valeur": 386,     "unite": "produits","variation": 6.7, "comparaison": "vs hier", "serie": [3,4,4,5,5,6,6] } ],
  "top": { "titre": "Produits les plus vendus", "unite": "vendus",
           "lignes": [ { "nom": "Brochette Mixte", "quantite": 62, "montant": 434000, "pourcentage": 100 } ] },
  "repartition": { "total": 1485000,
                   "lignes": [ { "libelle": "Boissons", "pourcentage": 42, "montant": 623700 } ] } }
```
`top.lignes[].pourcentage` = longueur de la barre (100 = meilleur). `repartition` : 4 lignes maximum (4 couleurs).
Pour une réception : libellés « Réservations », « Nuitées vendues », titre « Chambres les plus réservées », unité « nuits » — c’est le backend qui décide des textes.

### GET `/espaces/{slug}/tableau-de-bord/evolution/?periode=jour|semaine|mois`
`jour` : 7 points · `semaine` : 6 points · `mois` : 6 points (minimum 1 point).
```json
{ "periode_libelle": "7 derniers jours (14 – 20 déc.)", "variation": "+11,2%",
  "points": [ { "libelle": "Lun", "libelle_long": "Lun. 14 déc.", "valeur": 1320000 } ] }
```

## 4. Notes Django
Le détail (modèles, permissions, sécurité, plan de livraison) est dans le dossier `espace-pro-backend/docs/`.
- CORS (si le front est sur un autre domaine) : `django-cors-headers`, `CORS_ALLOWED_ORIGINS` explicite, `CORS_ALLOW_CREDENTIALS = True`,
  en-têtes autorisés : `authorization`, `content-type`, `idempotency-key`, `x-requested-with`.
- Numérotation `FAC-AAAA-NNNN` et horodatage : toujours côté serveur (transaction atomique), jamais côté front.
- Ne jamais supprimer une facture : l’annulation change le statut et garde la raison, l’auteur et la date.

## 5. Où ça se branche dans le code
| Besoin | Fichier |
|---|---|
| Changer l’URL ou l’authentification (JWT en mémoire + rafraîchissement) | `src/services/http.js`, `.env.local` |
| Un champ JSON porte un autre nom | `src/services/mappers.js` (un seul endroit) |
| Ajouter une route | `src/services/api.js` + (démo) `src/services/demo/demoServer.js` |
| Données d’amorçage (établissement, espaces) | `src/App.jsx` (chargées au démarrage, écran d’erreur + « Réessayer ») |
| Passer du faux au vrai backend | `VITE_API_MODE=http` |

---

## Administration (page cachée `/admin`)

Page du front accessible en tapant `/admin` dans l’adresse (ou `#/admin` sur un hébergement statique). Aucun lien dans l’application, `noindex`. **Ce n’est pas une protection** : toutes les routes ci-dessous exigent un JWT d’un compte au rôle `admin` (403 sinon). L’hébergement du front doit renvoyer `index.html` pour `/admin` (règle « fallback SPA »).

Fonctions : créer/modifier/désactiver des utilisateurs, choisir leur rôle, leur donner accès aux interfaces (Réception, Lounge-Bar, Terrasse), autoriser ou non l’annulation des factures, voir et déconnecter les utilisateurs connectés.

> « Autoriser la suppression des factures » est implémenté comme **droit d’annuler** une facture non payée (avec motif). Une facture n’est jamais supprimée (règle comptable, décision D8 et cahier des charges §5.3).

| Route | Rôle |
|---|---|
| `POST /auth/connexion-admin/` `{identifiant, mot_de_passe}` → `{access, utilisateur:{id,nom,role:"admin"}}` | connexion de l’administrateur (même JWT/cookie que `/auth/connexion/`) |
| `GET /admin-api/utilisateurs/?q=` → `[Utilisateur]` | liste |
| `POST /admin-api/utilisateurs/` → `Utilisateur` | création (`mot_de_passe` obligatoire, ≥ 10 caractères) |
| `PATCH /admin-api/utilisateurs/{id}/` → `Utilisateur` | modification ; `mot_de_passe` facultatif = réinitialisation ; `actif:false` coupe les sessions |
| `GET /admin-api/sessions/` → `[Session]` | utilisateurs connectés (rafraîchi toutes les 20 s) |
| `POST /admin-api/sessions/{id}/revoquer/` → `204` | déconnexion forcée (blacklist du refresh token) |

```json
// Utilisateur
{ "id": 3, "nom": "Marie K.", "identifiant": "marie", "role": "commercial",
  "espaces": ["lounge-bar"], "peut_annuler_factures": true, "actif": true,
  "derniere_connexion_iso": "2026-12-21T13:30:00+01:00" }
// Session
{ "id": 11, "utilisateur": { "id": 3, "nom": "Marie K.", "role": "commercial" },
  "espace": "lounge-bar", "debut_iso": "…", "derniere_activite_iso": "…" }
```
`role` ∈ `receptionniste | commercial | directeur | admin`. `espaces` n’est renseigné que pour `receptionniste` et `commercial` (au moins un) ; `directeur` voit tous les espaces en lecture ; `admin` n’a que cette page. `peut_annuler_factures` n’a de sens que pour `receptionniste`/`commercial`.

Erreurs (`{ "erreur": "…" }`) : `400` champ invalide (identifiant 3–30 car. `[a-z0-9._-]`, mot de passe < 10, aucun espace choisi), `409` identifiant déjà pris ou dernier administrateur actif, `403` pas admin, `404` introuvable.

### Administration : chambres et produits (réservé `admin`)

Les chambres et les produits sont **deux familles de tables distinctes** (voir `02-MODELES.md`, §« Chambres et produits »). Aucune suppression de chambre ni de produit : on les rend indisponibles / on les retire de la vente (les factures les référencent).

| Route | Rôle |
|---|---|
| `GET/POST /admin-api/categories-chambres/` · `PATCH/DELETE …/{id}/` | catégories de chambres `{id, nom, prix_nuit, nb_chambres}` ; `DELETE` → 409 si des chambres l’utilisent |
| `GET/POST /admin-api/chambres/` · `PATCH …/{id}/` | chambres `{id, numero, categorie:{id,nom}, prix_nuit, disponible}` ; **`prix_nuit` est calculé par le serveur depuis la catégorie, jamais envoyé** ; `numero` unique (409) |
| `GET/POST /admin-api/categories-produits/` · `PATCH/DELETE …/{id}/` | catégories de produits `{id, nom, nb_produits}` ; `DELETE` → 409 si des produits l’utilisent |
| `GET/POST /admin-api/produits/` · `PATCH …/{id}/` | produits `{id, nom, categorie:{id,nom}, prix, espaces:["lounge-bar","terrasse"], actif}` ; au moins un espace |

Corps d’écriture : catégorie de chambres `{nom, prix_nuit}` · chambre `{numero, categorie, disponible?}` · catégorie de produits `{nom}` · produit `{nom, categorie, prix, espaces, actif}`. Prix : entiers FCFA > 0. Un changement de prix n’affecte jamais les factures déjà émises (nom et prix sont figés sur les lignes).

## Direction (page « Direction » de l’accueil, lecture seule)

Réservé au rôle `directeur` (et refusé à tous les autres, `admin` compris : l’administrateur gère les comptes, il ne consulte pas les chiffres). Le directeur se connecte depuis la carte « Direction » de l’accueil avec `POST /auth/connexion/` et `espace: "direction"` ; la réponse contient `utilisateur.role = "directeur"`. Un utilisateur d’un autre rôle reçoit `403 {"erreur":"Accès refusé."}` sur cet espace.

### GET `/direction/tableau-de-bord/?espace=tous|reception|lounge-bar|terrasse&periode=jour|semaine|mois|personnalisee&du=AAAA-MM-JJ&au=AAAA-MM-JJ`
- `espace` : défaut `tous`. `periode` : défaut `semaine`. `du` et `au` : obligatoires (et lus) uniquement si `periode=personnalisee`.
- `jour` = aujourd’hui ; `semaine` = les 7 derniers jours (aujourd’hui inclus) ; `mois` = les 30 derniers jours. Les jours se comptent de minuit à minuit, fuseau Africa/Brazzaville (D10).
- Contrôles serveur (`400 {"erreur":"…"}`) : dates présentes et valides, début ≤ fin, fin non future (« La date de fin ne peut pas être dans le futur. »), durée ≤ 365 jours (« La période ne peut pas dépasser un an. »), espace connu.
- Seules les factures au statut **payée** comptent (jamais les annulées ni les non payées). Calcul par agrégations SQL (`Sum`, `Count`, `TruncHour|TruncDate|TruncWeek`), jamais de boucle Python sur les factures.
- La « période précédente » a la même durée et précède immédiatement `du` ; `variation` = (courant − précédent) / précédent × 100, arrondi à 0,1 ; `0` si le précédent vaut 0.

```json
{
  "periode": { "cle": "semaine", "libelle": "16 déc – 22 déc 2026", "du": "2026-12-16", "au": "2026-12-22", "precedente": "9 déc – 15 déc 2026" },
  "espace": "tous",
  "ca":           { "total": 10182552, "precedent": 9885000, "variation": 3.0, "spark": [1500000, 1620000, 1700000, 1843751] },
  "factures":     { "nombre": 950, "precedent": 895, "variation": 6.1 },
  "panier_moyen": { "valeur": 10718, "precedent": 11047, "variation": -3.0 },
  "par_espace": [
    { "slug": "reception",  "nom": "Réception",  "ca": 4395496, "nb_factures": 123, "part": 43.2, "variation": -2.6 },
    { "slug": "lounge-bar", "nom": "Lounge-Bar", "ca": 3210376, "nb_factures": 470, "part": 31.5, "variation": 6.1 },
    { "slug": "terrasse",   "nom": "Terrasse",   "ca": 2576680, "nb_factures": 357, "part": 25.3, "variation": 9.6 }
  ],
  "evolution": [
    { "label": "mer", "long": "mercredi 16 décembre", "valeurs": { "reception": 600000, "lounge-bar": 430000, "terrasse": 350000 } }
  ],
  "stock": [
    { "espace": "lounge-bar", "produit": "Eau Minérale", "categorie": "Boissons", "recu": 287, "vendu": 298, "disponible": 41 }
  ],
  "occupation": { "disponibles": 7, "occupees": 7, "indisponibles": 1, "total": 15, "taux": 47 }
}
```
Règles de contenu :
- `par_espace` contient **toujours les trois espaces** (même si `espace` filtre un seul espace) ; `part` = part de l’espace dans le CA total des trois espaces. Pour la Réception, `nb_factures` compte les séjours facturés.
- `evolution` : un point par heure (`jour`, de 8 h à 22 h par pas de 2 h), par jour (jusqu’à 31 jours) ou par semaine (au-delà). `label` = libellé court de l’axe, `long` = libellé du survol. `valeurs` ne contient que les espaces demandés (les trois si `espace=tous`). `ca.spark` = total de chaque point.
- `stock` : produits des espaces Lounge-Bar et Terrasse (tous les deux si `espace=tous`), **liste vide pour `reception`**. `recu`/`vendu` = quantités sur la période, `disponible` = stock actuel (somme des mouvements). Aucune ligne de mouvement n’est exposée. Le front signale « Stock bas » à ≤ 8 et « Rupture » à 0.
- `occupation` : `null` sauf pour `tous` et `reception`. Photo **actuelle** des chambres (indépendante de la période) ; `taux` = occupées / total × 100 arrondi.
- Cette route n’expose ni facture individuelle, ni client, ni téléphone, ni serveur : uniquement des totaux.
- Mode démo du front : `src/services/demo/demoDirection.js` renvoie exactement ce JSON.
