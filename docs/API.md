# Contrat d’API – Espace Pro (front React ⇄ backend Django)

Ce document liste **les données qui doivent venir du backend**, les routes à créer, et le JSON attendu pour chacune.
Le front est déjà prêt à les recevoir : `frontend/src/services/http.js` (transport), `frontend/src/services/mappers.js` (JSON → modèle de l’interface)
et `frontend/src/services/api.js` (fonctions appelées par les composants).
Le mode démo (`frontend/src/services/demo/demoServer.js`) répond aux **mêmes routes avec les mêmes JSON** : c’est un exemple exécutable du contrat.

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
| Détail d’une facture (client, serveur, table, règlement, lignes, annulation) | Historique (panneau de droite) | `GET /espaces/{slug}/factures/{id}/` |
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

### POST `/auth/connexion/`
Requête : `{ "espace": "reception", "identifiant": "caissier1", "mot_de_passe": "••••" }`
Réponse 200 : `{ "utilisateur": { "id": 7, "nom": "Christian M." } }` (+ `"token": "..."` si vous utilisez un jeton ; sinon cookie de session).
Erreurs : `400/401 { "erreur": "Identifiant ou mot de passe incorrect." }`, `403 { "erreur": "Vous n’avez pas accès à cet espace." }`.

### POST `/auth/deconnexion/` → `204` (ferme la session).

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
  "serveur": "Christian M.", "table": null, "mode_reglement": "Espèces",
  "lignes": [ { "nom": "Standard 101", "quantite": 2, "prix": 25000 }, { "nom": "Standard 102", "quantite": 1, "prix": 25000 } ],
  "total": 75000, "annulation": null }
```
Annulée : `"statut": "annulee", "annulation": { "raison": "Erreur sur le prix", "date_iso": "2026-12-20T17:02:00+01:00" }`.
`table` est `null` pour la réception ; pour une vente au comptoir `client.nom` peut être `"Client passage"` ou vide (le front affiche « Client passage »).

### POST `/espaces/{slug}/factures/` — création (clic sur « Imprimer la facture »)
```json
{ "client": { "nom": "Jean Test", "telephone": "06 123 45 67 8" },
  "lignes": [ { "produit": 1000, "quantite": 2 }, { "produit": 1001, "quantite": 1 } ] }
```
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
- **Session + CSRF (recommandé)** : le front envoie `credentials: "include"` et l’en-tête `X-CSRFToken` (valeur du cookie `csrftoken`) sur tous les POST.
  Pour que le cookie existe avant le premier POST, décorez `GET /etablissement/` avec `@ensure_csrf_cookie`.
  Avec le proxy de Vite (même origine) rien d’autre n’est nécessaire. Si le front est sur un autre domaine : `django-cors-headers`
  (`CORS_ALLOWED_ORIGINS`, `CORS_ALLOW_CREDENTIALS = True`), `CSRF_TRUSTED_ORIGINS`, `SESSION_COOKIE_SAMESITE = "None"` + `Secure` en HTTPS.
- **Jeton** : si vous préférez un jeton, renvoyez `token` à la connexion ; le front l’envoie en `Authorization: Bearer …`.
- Numérotation `FAC-AAAA-NNNN` et horodatage : toujours côté serveur (transaction atomique), jamais côté front.
- Ne jamais supprimer une facture : l’annulation change le statut et garde la raison, l’auteur et la date.

## 5. Où ça se branche dans le code
| Besoin | Fichier |
|---|---|
| Changer l’URL ou l’authentification | `frontend/src/services/http.js`, `frontend/.env.local` |
| Un champ JSON porte un autre nom | `frontend/src/services/mappers.js` (un seul endroit) |
| Ajouter une route | `frontend/src/services/api.js` + (démo) `frontend/src/services/demo/demoServer.js` |
| Données d’amorçage (établissement, espaces) | `frontend/src/App.jsx` (chargées au démarrage, écran d’erreur + « Réessayer ») |
| Passer du faux au vrai backend | `VITE_API_MODE=http` |
