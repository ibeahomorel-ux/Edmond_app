# Espace Pro — dossier de préparation du backend

Ce dossier contient tout ce qu’il faut pour développer le backend **Django + Django REST Framework** de l’application Espace Pro
(caisse et facturation de l’Hôtel Edmond : Réception, Lounge-Bar, Terrasse). Le front React existe déjà et attend ce backend.

| Fichier | Contenu |
|---|---|
| `01-CAHIER-DES-CHARGES.md` | Objectif, stack, contraintes techniques, périmètre, décisions à valider |
| `02-MODELES.md` | Tous les modèles Django (champs, contraintes, index) + schéma des relations |
| `03-CONTRAT-API.md` | Routes et JSON attendus par le front (copie de `API.md` du front, **source de vérité**) |
| `04-REGLES-METIER.md` | Rôles et permissions, création/annulation de facture, numérotation, formules du tableau de bord |
| `05-SECURITE.md` | Exigences de sécurité (JWT, autorisations, durcissement, OWASP API Top 10) |
| `06-ARCHITECTURE.md` | Arborescence du projet, découpage en applications, configuration, conventions de code |
| `07-PLAN-DE-LIVRAISON.md` | Jalons ordonnés avec critères d’acceptation |
| `../.codex/` | Les trois agents IA (développeur, QA, sécurité) et leurs compétences (skills) |
| `../AGENTS.md` | Point d’entrée lu par les agents : règles communes |

Ordre de lecture pour un agent ou un développeur : 01 → 04 → 02 → 03 → 05 → 06 → 07.

**Règle d’or** : le contrat `03-CONTRAT-API.md` ne se modifie qu’avec l’accord du front (le front a des « mappers » qui en dépendent).
