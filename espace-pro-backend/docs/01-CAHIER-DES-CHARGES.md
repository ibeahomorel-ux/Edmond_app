# 01 — Cahier des charges du backend

## 1. Objectif
Fournir l’API REST sécurisée qui alimente l’application React Espace Pro : authentification des employés par espace,
catalogue, création et consultation des factures, annulation motivée, tableau de bord de ventes.
Le backend est **la seule source de vérité** pour : prix, totaux, numéros de facture, dates, droits d’accès, statuts.
Le front ne fait aucune confiance entre lui et le serveur : tout ce qu’il envoie est revalidé.

## 2. Stack imposée
| Élément | Choix |
|---|---|
| Langage | Python ≥ 3.12 |
| Framework | Django 5.x (LTS en vigueur au démarrage) + Django REST Framework |
| Authentification | `djangorestframework-simplejwt` (JWT access court + refresh en cookie HttpOnly, rotation + liste noire) |
| Base de données | PostgreSQL ≥ 15 (SQLite uniquement pour les tests locaux rapides) |
| Documentation d’API | `drf-spectacular` (OpenAPI 3, `/api/schema/`, Swagger désactivé en production) |
| Filtrage | `django-filter` |
| CORS | `django-cors-headers` (liste blanche explicite) |
| Limitation de débit | Throttling DRF + `django-axes` (verrouillage après échecs de connexion) |
| Mots de passe | Argon2 (`argon2-cffi`) |
| Configuration | variables d’environnement (`django-environ`), jamais de secret dans le dépôt |
| Tests | `pytest`, `pytest-django`, `factory_boy`, `pytest-cov` |
| Qualité | `ruff` (lint + format), `mypy` léger (facultatif), `pre-commit` |
| Sécurité outillée | `bandit`, `pip-audit`, `python manage.py check --deploy` |
| Serveur | Gunicorn derrière Nginx (HTTPS obligatoire) ; Docker conseillé |

## 3. Périmètre fonctionnel (MVP = ce que le front utilise déjà)
1. Établissement (singleton) : infos affichées sur le ticket.
2. Espaces de travail (3 au départ, extensibles sans changer le code) : type `chambres` ou `produits`.
3. Comptes employés rattachés à un ou plusieurs espaces avec un rôle.
4. Catalogue par espace : catégories + produits/chambres (CRUD via l’admin Django, **lecture seule** via l’API).
5. Factures : création (idempotente), liste filtrable, détail, annulation motivée. Jamais de suppression.
6. Tableau de bord : KPI, top, répartition, évolution (calculés par agrégation en base).
7. Journal d’audit : connexions, créations, annulations, changements de prix.
8. Administration Django (back-office) pour gérer établissement, espaces, comptes, catalogue, et consulter le journal.

Hors périmètre du MVP (prévoir seulement la place dans les modèles) : paiements mobiles réels, stocks, impression directe, multi-établissements,
modification de facture, remboursement partiel.

## 4. Contraintes non fonctionnelles
- **Performance** : liste de factures < 300 ms avec 100 000 factures (index + pagination, `select_related`/`prefetch_related`, pas de N+1). Taille de page plafonnée à 50.
- **Fiabilité** : création de facture dans une transaction atomique ; numéro séquentiel sans trou ni doublon même en concurrence.
- **Intégrité comptable** : une facture émise est immuable (sauf passage à « annulée »). Les lignes figent nom et prix du produit au moment de la vente.
- **Fuseau horaire** : `TIME_ZONE = "Africa/Brazzaville"`, `USE_TZ = True`, dates exposées en ISO 8601 avec décalage (`+01:00`).
- **Langue** : `LANGUAGE_CODE = "fr"`, tous les messages d’erreur renvoyés au front sont en français et affichables tels quels.
- **Monnaie** : FCFA, entiers (`PositiveIntegerField`). Aucune virgule flottante pour l’argent.
- **Observabilité** : logs JSON structurés, identifiant de requête, aucun mot de passe/jeton/téléphone complet dans les logs.
- **Compatibilité** : toute modification du contrat d’API est rétro-compatible ou versionnée (`/api/v2/`).

## 5. Décisions métier (validées avec le client)
| # | Sujet | Décision |
|---|---|---|
| D1 | Qui peut annuler une facture ? | `gerant` et `admin` seulement (le caissier demande) |
| D2 | Rôles | `caissier`, `gerant`, `admin` ; le caissier voit **toutes** les factures de ses espaces |
| D3 | Durées JWT | access 10 min ; refresh 8 h (une journée de travail), rotation à chaque usage |
| D4 | Verrouillage de connexion | 5 échecs → 15 min (par identifiant + IP) |
| D5 | Informations de service | `serveur` = employé connecté, seul champ ; **pas de `table` ni de `mode_reglement`** |
| D6 | Un employé peut-il se connecter à plusieurs espaces ? | Oui, via `AccesEspace` ; la connexion est vérifiée pour l’espace choisi |
| D7 | Numérotation | `FAC-AAAA-NNNN`, séquence unique par année tous espaces confondus (comme dans la maquette) |
| D8 | Conservation des données | Factures conservées au minimum 10 ans, aucune suppression (durée à confirmer avec le comptable) |
| D9 | TVA | Non appliquée (total = somme des lignes), champ prévu mais désactivé |
| D10 | Heure de clôture de la « journée » du tableau de bord | Minuit, fuseau Africa/Brazzaville |
| D11 | Déconnexion | Fonctionne avec le cookie refresh valide et `X-Requested-With`, sans access token valide ; un cookie absent, expiré ou invalide est tout de même effacé. |

## 6. Définition de « terminé » pour toute fonctionnalité
1. Conforme à `03-CONTRAT-API.md` (clés, types, codes HTTP, messages).
2. Authentifiée, autorisée par rôle **et** par espace, testée (cas nominal + refus + entrées invalides).
3. Couverture de tests ≥ 90 % sur le code métier (`services`, `permissions`, `serializers`).
4. `ruff`, `pytest`, `bandit`, `pip-audit`, `check --deploy` sans erreur.
5. Revue de l’agent QA puis de l’agent sécurité sans point bloquant.
