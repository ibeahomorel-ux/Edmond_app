---
name: controle-qualite-tests
description: Contrôle de la qualité des tests du backend Espace Pro — couverture utile, tests qui prouvent vraiment quelque chose, matrice des rôles, concurrence, mutations manuelles. À utiliser pour juger si les tests d’un lot sont suffisants et fiables.
---

# Contrôle qualité des tests

## 1. Mesurer
```bash
pytest --cov=apps --cov-report=term-missing --cov-fail-under=90
pytest -p no:randomly -x      # ordre stable ; puis relancer avec pytest-randomly pour détecter les dépendances d’ordre
```
La couverture est un **plancher**, pas la preuve. Lire les lignes non couvertes (`term-missing`) : si ce sont des branches d’erreur ou de droits, c’est grave.

## 2. Un test est-il utile ? (6 questions)
1. Échouerait-il si je cassais la règle ? → **mutation manuelle** : changer `>=` en `>`, enlever un filtre d’espace, supprimer un `select_for_update`, remplacer `produit.prix` par `ligne["prix"]`. Si les tests restent verts, ils sont insuffisants.
2. Vérifie-t-il le **résultat** (corps JSON complet, état en base) et pas seulement le code HTTP 200 ?
3. Couvre-t-il les chemins d’échec (400/401/403/404/409/429) ?
4. Est-il indépendant (pas d’ordre, pas d’état partagé, pas d’horloge réelle, pas de réseau) ?
5. Son nom décrit-il le comportement ? Son arrange/act/assert est-il lisible ?
6. Utilise-t-il des données factices (aucune donnée réelle) ?

## 3. Couverture obligatoire par fonctionnalité
| Fonctionnalité | Tests indispensables |
|---|---|
| Connexion/JWT | succès, mauvais mot de passe (même message), accès à l’espace refusé, cookie (flags), refresh absent du JSON, rotation, réutilisation, verrouillage (429), utilisateur inactif |
| Catalogue | filtre catégorie, recherche, pagination (page hors bornes), produits inactifs masqués, autre espace invisible |
| Création de facture | nominal ×2 types d’espace, quantités limites, doublon de produit, produit d’un autre espace/inactif, prix client ignoré, téléphone invalide (chambres), idempotence, numérotation concurrente, journal d’audit |
| Liste/détail de factures | filtres `q`/`date`, tri, taille plafonnée, caissier autorisé à toutes les factures de ses espaces, autre espace → 404, nombre de requêtes |
| Annulation | gérant ok, caissier 403, déjà annulée 409, raison vide/trop longue, exclusion du tableau de bord, journal |
| Tableau de bord | valeurs exactes sur jeu de données connu, variation (hier = 0), périodes vides = 0, fuseau (vente à 23:30 locale), annulées exclues, cache |
| Immuabilité | modification/suppression d’une facture ou d’une ligne → erreur |
| Admin | facture/journal en lecture seule |

## 4. Anti-patterns à signaler
- `assert response.status_code == 200` seul · `assert True` · test sans assertion · `try/except` qui masque l’échec.
- Mock de la base ou du service testé (on teste le mock).
- Tests qui dépendent de `datetime.now()` ou de l’ordre de la base (utiliser `freezegun`, `order_by`).
- Fixtures gigantesques partagées modifiées par les tests.
- Copier-coller de 10 tests presque identiques : paramétrer (`pytest.mark.parametrize`).
- Skip/xfail sans ticket.

## 5. Vérification de la concurrence
Les tests de numérotation et d’idempotence doivent s’exécuter sur **PostgreSQL** avec `@pytest.mark.django_db(transaction=True)` et plusieurs threads. Vérifier qu’ils échouent bien si on retire `select_for_update()` (mutation manuelle).

## 6. Rapport
Pour chaque lot : couverture globale et du code métier ; liste des **trous** (fonctionnalité → test manquant) classés par gravité ; mutations tentées et résultat ; tests fragiles à corriger.
Un test manquant sur une règle d’argent, de droits ou de numérotation est **Bloquant** ; sur un cas d’erreur ordinaire, **Majeur** ; sur du cosmétique, **Mineur**.
