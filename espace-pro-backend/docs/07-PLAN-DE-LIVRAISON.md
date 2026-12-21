# 07 — Plan de livraison (jalons ordonnés)

Chaque jalon se termine par : tests verts, `ruff`, revue QA, revue sécurité (voir `.codex/`). Ne jamais commencer le suivant avant la fermeture du précédent.

| # | Jalon | Contenu | Critères d’acceptation |
|---|---|---|---|
| J0 | Socle | Projet Django, settings en 4 fichiers, `core` (mixins, pagination, gestionnaire d’erreurs), Docker, CI (ruff, pytest, bandit, pip-audit), `.env.example` | `manage.py check --deploy` propre avec `prod.py` ; erreur 404/500 renvoient `{erreur}` |
| J1 | Comptes + JWT | `Utilisateur`, `AccesEspace`, connexion/rafraichir/déconnexion, cookie refresh, liste noire, axes, throttling, `JournalAudit` | SEC-01 à 09 testés ; refresh réutilisé ⇒ révocation ; 429 après 5 échecs |
| J2 | Référentiels | `Etablissement`, `Espace`, `Categorie`, `Produit`, admin Django, commande `charger_donnees_demo`, routes `etablissement/`, `espaces/`, `produits/` | JSON identique au contrat ; produits inactifs invisibles ; pas de N+1 (test `assertNumQueries`) |
| J3 | Factures (écriture) | `Facture`, `LigneFacture`, `SequenceFacture`, `CleIdempotence`, création idempotente, annulation | Concurrence : 20 créations parallèles = 20 numéros distincts consécutifs ; rejeu de clé = même facture ; prix client ignorés ; annulation par caissier = 403 |
| J4 | Factures (lecture) | Liste filtrée/paginée, détail, portée par espace ; le caissier lit toutes les factures de ses espaces | IDOR : un utilisateur de la terrasse ne lit jamais une facture de la réception (404) ; < 300 ms sur 100 000 factures |
| J5 | Tableau de bord | Services d’agrégation, 2 routes, cache 60 s | Valeurs égales à un calcul de référence sur jeu de données connu ; périodes sans vente = 0 ; annulées exclues |
| J6 | Durcissement | OpenAPI, test de conformité au contrat, revue sécurité complète, sauvegardes, documentation d’exploitation | Aucun point bloquant ou majeur ouvert ; couverture ≥ 90 % du métier |
| J7 | Intégration front | Passage de `VITE_API_MODE=http`, essais de bout en bout (Playwright) sur les 3 espaces | Parcours : connexion → vente → ticket → historique → annulation → tableau de bord |

## Tests de conformité au contrat (J6)
Un test charge `03-CONTRAT-API.md` (ou le schéma OpenAPI) et vérifie, pour chaque route, les clés, types et codes HTTP. Toute divergence fait échouer la CI.
