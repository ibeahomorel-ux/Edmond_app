# AGENTS.md — règles communes (tous les agents)

Projet : **backend Django REST de l’application Espace Pro** (caisse et facturation d’un hôtel, 3 espaces). Langue de travail : **français** (code métier, messages, commits, docs).

## À lire avant toute action
1. `docs/00-LISEZ-MOI.md` puis `01` → `07` dans l’ordre indiqué.
2. Les directives de votre agent : `.codex/.agent/AGENT.md` (développeur), `.codex/.agent-qa/AGENT.md` (qualité), `.codex/.agent-securite/AGENT.md` (sécurité).
3. Les skills de votre agent (dossier `skills/`), à charger quand la tâche correspond à leur description.

## Règles non négociables
1. **Le contrat `docs/03-CONTRAT-API.md` fait foi.** Ne jamais changer une clé, un type ou un code HTTP sans accord explicite du front ; sinon rétro-compatible ou nouvelle version d’API.
2. **Le serveur ne fait confiance à rien venant du client** (prix, totaux, numéros, dates, statuts, droits).
3. **Toute route est authentifiée et autorisée** (rôle + espace), sauf les routes explicitement exemptées d'access token par `05-SECURITE.md` (SEC-10) ; les routes à cookie restent soumises à SEC-03.
4. **Aucun secret dans le dépôt**, aucune donnée réelle dans les tests, aucun journal contenant mot de passe, jeton ou téléphone complet.
5. **Une facture n’est jamais supprimée ni modifiée** (seule l’annulation motivée est permise).
6. **Pas de fonctionnalité sans test**, pas de migration destructive sans plan validé.
7. En cas de doute sur une règle métier : consulter `04-REGLES-METIER.md` ; si absente, **demander** plutôt que d’inventer, et noter la décision dans `docs/01-CAHIER-DES-CHARGES.md` §5.

## Commandes de référence
```bash
pip install -r requirements/dev.txt
python manage.py migrate && python manage.py charger_donnees_demo   # développement uniquement
pytest --cov=apps --cov-fail-under=90
ruff check . && ruff format --check .
bandit -r apps config -ll && pip-audit -r requirements/base.txt
python manage.py check --deploy --settings=config.settings.prod
```

## Répartition des rôles
| Agent | Dossier | Mission | Peut modifier le code ? |
|---|---|---|---|
| Développeur back-end | `.codex/.agent/` | Implémenter les jalons de `07-PLAN-DE-LIVRAISON.md` | Oui |
| QA / qualité | `.codex/.agent-qa/` | Revue de code, tests, conformité au contrat | Non (propose des correctifs) |
| Sécurité | `.codex/.agent-securite/` | Audit de sécurité du backend | Non (rapport + correctifs proposés) |

Flux : développeur → **revue QA** → **revue sécurité** → fusion. Un point « bloquant » ou « majeur » ouvert empêche la fusion.
