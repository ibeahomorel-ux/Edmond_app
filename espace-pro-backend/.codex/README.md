# .codex — agents IA du backend

```
.codex/
├── .agent/            Agent DÉVELOPPEUR back-end (écrit le code)
│   ├── AGENT.md       directives, méthode de travail, définition de « terminé »
│   └── skills/        architecture-api-rest · methodologie-developpement-api · securisation-api ·
│                      authentification-jwt · modelisation-django · tests-backend
├── .agent-qa/         Agent QA (qualité du code, ne modifie pas le code)
│   ├── AGENT.md
│   └── skills/        review-de-code · controle-qualite-tests · conformite-contrat-api
└── .agent-securite/   Agent SÉCURITÉ (revue de sécurité, ne modifie pas le code)
    ├── AGENT.md
    └── skills/        revue-securite-backend · audit-authentification-jwt ·
                       audit-autorisations-idor · audit-configuration-et-dependances
```
Un **skill** = un dossier avec un `SKILL.md` (en-tête `name` + `description`, puis la méthode). L’agent le charge quand la tâche correspond à sa description.

## Comment lancer un agent (exemples de consignes)
- Développeur : « Lis `AGENTS.md` et `.codex/.agent/AGENT.md`, puis réalise le jalon J1 du plan de livraison. »
- QA : « Lis `.codex/.agent-qa/AGENT.md` et fais la revue de code du dernier lot (`git diff main...`) avec le skill `review-de-code`. »
- Sécurité : « Lis `.codex/.agent-securite/AGENT.md` et audite le jalon J1 avec les skills d’authentification et d’autorisation. »

Si votre outil attend un autre emplacement (ex. `.codex/skills/`), conservez ce contenu tel quel et ajoutez simplement un lien ou une copie vers le dossier attendu : seuls les fichiers `AGENT.md` et `SKILL.md` comptent.
