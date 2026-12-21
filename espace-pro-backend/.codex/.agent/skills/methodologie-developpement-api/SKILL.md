---
name: methodologie-developpement-api
description: Méthodologie pour développer une fonctionnalité d’API du backend Espace Pro de A à Z (analyse du contrat, tests d’abord, implémentation en couches, vérifications, livraison). À utiliser au démarrage de chaque jalon ou fonctionnalité.
---

# Méthodologie de développement d’une API

## Étape 0 — Cadrage (5 min)
- Quel jalon (`07-PLAN-DE-LIVRAISON.md`) ? Quelle(s) route(s) du contrat ? Quelles règles de `04-REGLES-METIER.md` ? Quelles exigences `SEC-xx` ?
- Écrire en tête de la tâche : **Entrées → Règles → Sorties → Erreurs → Droits**. Exemple (annulation) :
  Entrées `{raison}` · Règles §4 · Sorties facture complète · Erreurs 400/404/409/403 · Droits gérant/admin de l’espace.

## Étape 1 — Contrat d’abord
Copier l’exemple JSON du contrat dans un test (`tests/contrat/…`) : c’est le test d’acceptation. Si le contrat est ambigu, **demander** avant d’interpréter.

## Étape 2 — Tests avant le code (ou en parallèle)
Ordre des tests à écrire pour une route :
1. Nominal (statut + corps conforme au contrat).
2. Authentification : sans jeton → 401 ; jeton expiré → 401.
3. Autorisation : chaque rôle ; utilisateur d’un autre espace → 404 ; rôle insuffisant → 403.
4. Validation : champs manquants, trop longs, types faux, champs inconnus, valeurs limites (0, 1, 99, 100).
5. Intégrité : tentative de forcer `total`, `prix`, `numero`, `statut` dans le corps → ignorés/refusés.
6. Concurrence/idempotence pour les écritures.
7. Requêtes SQL : nombre maximal (`django_assert_max_num_queries`).

## Étape 3 — Implémentation par couches (toujours dans cet ordre)
`models.py` → `makemigrations` (relire le SQL : `sqlmigrate`) → `selectors.py`/`services.py` → `serializers.py` → `permissions.py` → `views.py` → `urls.py` → `admin.py` → OpenAPI.

## Étape 4 — Qualité locale
```bash
pytest -x --cov=apps --cov-fail-under=90
ruff check . && ruff format .
bandit -r apps config -ll
python manage.py makemigrations --check --dry-run
python manage.py check --deploy --settings=config.settings.prod
```

## Étape 5 — Auto-revue avant de demander la revue QA
Relire son propre diff avec cette grille : (1) une règle métier est-elle dans une vue ? (2) un `objects.get(pk=…)` sans filtre d’espace ? (3) un champ du client est-il utilisé tel quel ? (4) un message d’erreur révèle-t-il trop ? (5) un test manque-t-il pour chaque `if` ? (6) la migration est-elle réversible ? (7) la doc/OpenAPI est-elle à jour ?

## Étape 6 — Livraison
Commit atomique `feat(facturation): création de facture idempotente` + compte rendu au format de `AGENT.md`. Une PR = un lot cohérent (≤ ~400 lignes utiles).

## Gestion des changements de contrat
1. Ne jamais renommer/supprimer une clé existante. 2. Ajouter une clé optionnelle = rétro-compatible (prévenir le front). 3. Changement incompatible = nouvelle version `/api/v2/…` + période de coexistence. 4. Mettre à jour `03-CONTRAT-API.md` **et** la copie `API.md` du front dans le même lot.

## Définition de « terminé »
Voir `docs/01-CAHIER-DES-CHARGES.md` §6 : contrat respecté, authentifié/autorisé/testé, couverture ≥ 90 % du métier, outils verts, revues QA et sécurité sans point bloquant.

## Pièges fréquents du projet
- Calculer le total côté vue au lieu du service (les deux divergent).
- Numéro de facture généré par `count()+1` (doublons en concurrence) : utiliser `SequenceFacture` verrouillée.
- Jour « aujourd’hui » calculé en UTC : toujours en `Africa/Brazzaville` (`timezone.localdate()`).
- Renvoyer les lignes dans la liste des factures (lenteur) ou oublier de les renvoyer dans le détail.
- Oublier d’exclure les factures `annulee` des agrégations du tableau de bord.
