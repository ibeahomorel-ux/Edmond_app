# Données de démonstration — Espace Pro

Ce document décrit le jeu de données de démonstration réaliste de **Hôtel Edmond** et la procédure sécurisée pour alimenter un environnement local (SQLite) ou de **staging / test dans le cloud**, sans jamais exposer de mot de passe dans le code source ni compromettre une base de production.

---

## 1. Données créées par `seed_demo_data`

### Établissement & espaces
- **Établissement** : Hôtel Edmond — *Service d’exception* — Avenue Félix Éboué, Centre-ville, Brazzaville (`+242 06 400 20 10`).
- **Espaces** :
  - `reception` (**Réception**, type `chambres`)
  - `lounge-bar` (**Lounge-Bar**, type `produits`)
  - `terrasse` (**Terrasse**, type `produits`)
  - `direction` (**Direction**, type `direction`)

### Chambres (24 chambres dans `reception`)
| Catégorie | Tarif / nuit | Chambres | Particularité |
|---|---:|---|---|
| Standard | 25 000 FCFA | `Standard 101` → `110` (10) | `Standard 110` marquée **indisponible** (`actif=False`) |
| Confort | 35 000 FCFA | `Confort 201` → `206` (6) | Disponibles |
| Suite | 60 000 FCFA | `Suite 301` → `304` (4) | Disponibles |
| VIP | 90 000 FCFA | `VIP 401` → `404` (4) | Disponibles |

### Produits & catégories
- **Terrasse** : **24 produits** répartis dans 4 catégories (`Boissons` : 9, `Plats` : 7, `Desserts` : 5, `Autres` : 3).
- **Lounge-Bar** : **17 produits** répartis dans 3 catégories (`Boissons` : 9, `Desserts` : 5, `Autres` : 3 — sans `Plats`).
- Tous les noms correspondent exactement au référentiel d’icônes du frontend (`frontend/src/icons.jsx`).

### Données commerciales historiques (90 factures)
- **30 factures par espace** (`reception`, `lounge-bar`, `terrasse`), réparties de manière déterministe sur environ **10 mois** : aujourd’hui (4), hier (3), 6 derniers jours (5), 6 dernières semaines (6), mois précédents (12).
- **6 factures annulées** (2 par espace) avec motif (`annulation_raison`), auteur (`annulee_par`) et date d’annulation (`annulee_le`).
- Tous les totaux (`total_ligne = prix_unitaire × quantite` et `total = somme(total_ligne)`) et les numéros `FAC-AAAA-NNNN` respectent strictement les modèles `SequenceFacture`, `Facture` et `LigneFacture`.
- Journal d’audit renseigné (`FACTURE_CREEE`, `FACTURE_ANNULEE`).

---

## 2. Comptes de démonstration

Aucun mot de passe n’est inscrit en dur dans le code source.

| Identifiant | Nom affiché | Rôle | Espace(s) autorisé(s) | Annulation de factures | Usage |
|---|---|---|---|---|---|
| `admin.edmond` | Administrateur Edmond | `admin` | Tous + `/admin` | Oui | Administration complète (utilisateurs, sessions, chambres, produits) |
| `direction.edmond` | Directeur Edmond | `directeur` | `direction` (lecture seule sur tous les espaces) | Non | Tableau de bord global Direction (CA, activité par espace, occupation) |
| `reception.caissier` | Christian M. | `caissier` | `reception` | Non | Caisse Réception uniquement (pas de tableau de bord ni annulation) |
| `reception.gerant` | Nadine B. | `gerant` | `reception` | Oui | Caisse + Tableau de bord + annulation Réception |
| `lounge.caissier` | Marie K. | `caissier` | `lounge-bar` | Oui | Caisse Lounge-Bar + annulation autorisée exceptionnellement |
| `terrasse.caissier` | Patrick N. | `caissier` | `terrasse` | Non | Caisse Terrasse uniquement |
| `terrasse.gerant` | Prince N. | `gerant` | `terrasse`, `lounge-bar` | Oui | Multi-espaces bar/terrasse + Tableau de bord + annulation |
| `inactif.demo` | Ancien Employé | `caissier` | `terrasse` | Non | Compte **désactivé** (`is_active=False`) pour tester le rejet à la connexion |

---

## 3. Exécution en local (SQLite)

1. Préparer la base après migrations :
   ```bash
   cd backend
   python manage.py migrate
   ```
2. Définir un mot de passe temporaire (≥ 10 caractères, non commun) via variable d’environnement — ou laisser la commande vous le demander interactivement / en générer un aléatoirement :
   ```bash
   # PowerShell (Windows)
   $env:DEMO_USER_PASSWORD="Votre-Mot-De-Passe-Demo-2026!"
   python manage.py seed_demo_data
   ```
   ```bash
   # Linux / macOS
   DEMO_USER_PASSWORD="Votre-Mot-De-Passe-Demo-2026!" python manage.py seed_demo_data
   ```
3. Options utiles :
   - `--reset-passwords` : réinitialise les mots de passe des comptes de démo existants.
   - Idempotence : relancer `python manage.py seed_demo_data` **ne crée aucun doublon** (les factures ne sont insérées que si la table `Facture` est vide ; les autres référentiels utilisent `get_or_create` / `update_or_create`).

> `python manage.py charger_donnees_demo` reste disponible comme alias de compatibilité vers `seed_demo_data` (sans mot de passe codé en dur).

---

## 4. Procédure pour un environnement cloud de staging / test

La commande est **verrouillée par défaut** lorsque `DEBUG=False` afin d’empêcher toute insertion accidentelle en production.

Pour un environnement de **staging / test distant uniquement** :

1. Vérifier que la variable `DATABASE_URL` pointe bien vers la base **de staging** (jamais vers la base de production).
2. Définir temporairement dans l’environnement du conteneur / service :
   - `DEMO_SEED_ENABLED=True`
   - `DEMO_USER_PASSWORD=<mot-de-passe-fort-staging>`
3. Exécuter manuellement (jamais automatiquement au démarrage) :
   ```bash
   python manage.py migrate --noinput
   python manage.py seed_demo_data --confirm-demo
   ```
4. **Retirer immédiatement** `DEMO_SEED_ENABLED` (ou la remettre à `False`) et supprimer `DEMO_USER_PASSWORD` de l’environnement après le chargement.

> [!CAUTION]
> **Ne définissez jamais `DEMO_SEED_ENABLED=True` en production.** Aucun script de démarrage (`wsgi.py`, migrations, `prod.py`) ne lance `seed_demo_data` automatiquement.

---

## 5. Séparation démo / réel

- En **local** : `backend/db.sqlite3` est ignoré par Git (`.gitignore`). Pour repartir d’une base vierge, supprimez uniquement `backend/db.sqlite3` local puis relancez `migrate` et `seed_demo_data`.
- En **production** : base PostgreSQL dédiée, `DEBUG=False`, `DEMO_SEED_ENABLED=False`, comptes créés via `createsuperuser` ou l’interface `/admin`.
