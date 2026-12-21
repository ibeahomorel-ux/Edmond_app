---
name: review-de-code
description: Méthode de revue de code (code review) du backend Django/DRF Espace Pro — grille de lecture, niveaux de gravité, commentaires utiles, pièges Django/DRF, performance, lisibilité. À utiliser pour relire un diff ou une PR.
---

# Revue de code (code review)

## 1. Objectif d’une revue
Trouver les défauts **avant** la production et partager la connaissance. On revoit le **code**, pas la personne. Chaque remarque = *fichier:ligne* + *problème* + *impact* + *correctif proposé*.

## 2. Préparer
- Comprendre l’intention : jalon, contrat visé, règle métier (`04`). Lire d’abord les **tests**, puis le service, puis la vue : si les tests ne racontent pas le comportement, c’est déjà un défaut.
- Taille : un lot > 400 lignes utiles est difficile à revoir correctement → demander de le scinder.
- Lancer : `git diff main...HEAD --stat`, `pytest`, `ruff`, `makemigrations --check`.

## 3. Grille de lecture (dans cet ordre)
### A. Exactitude
- Le code fait-il ce que dit la règle métier ? Cas limites : liste vide, 0, quantité 99/100, texte vide ou espaces, double clic, utilisateur sans accès, jour qui change à minuit (Africa/Brazzaville), année qui change (numérotation).
- Argent : entiers uniquement, pas de `float`, total recalculé côté serveur, arrondis des pourcentages (somme = 100).
- Transactions : écritures multiples dans un `atomic()` ? verrou (`select_for_update`) là où deux requêtes peuvent se marcher dessus ?
- Gestion d’erreur : une exception avalée (`except: pass`) ? un `Http404`/`ErreurMetier` correct ? message en français ?

### B. Conception
- Vue mince ? Règle métier dans `services.py` ? Lecture dans `selectors.py` ? Pas de logique dans le serializer ni dans un signal.
- Une fonction = une responsabilité, ≤ ~40 lignes, ≤ 4 paramètres (sinon `*,` mots-clés ou dataclass).
- Duplication : 3e copie = factoriser. Mais pas d’abstraction prématurée.
- Couplage : une app ne touche pas aux modèles internes d’une autre sans passer par son service/selector (exception : clés étrangères).

### C. Django/DRF — pièges classiques
| Piège | À chercher |
|---|---|
| N+1 | boucle qui accède à `obj.relation.champ` sans `select_related/prefetch_related` |
| `fields = "__all__"` | exposition involontaire |
| `Model.objects.get(pk=…)` sans filtre d’espace | IDOR |
| `save()` sans `update_fields` sur grosse table, ou écrasement concurrent | perte de mise à jour |
| `queryset` évalué à l’import (attribut de classe) | données périmées |
| `timezone.now()` vs `datetime.now()` ; `date.today()` | fuseau faux |
| `QuerySet.count()` dans un `if` | utiliser `exists()` |
| Signal qui fait de la logique métier | caché, non testable |
| `default=[]`/`{}` mutable | utiliser `default=list` |
| Migration qui supprime/renomme sans plan | perte de données |
| `get_or_create` hors transaction avec contrainte unique | `IntegrityError` en concurrence |
| Pagination qui charge tout (`list(qs)`) | mémoire |

### D. Performance
Liste : nombre de requêtes constant (indépendant de la taille de page) ; index couvrant filtre + tri ; agrégations en SQL ; cache du tableau de bord (60 s) invalidé correctement ; pas de sérialisation d’objets lourds inutiles.

### E. Lisibilité et maintenabilité
Noms français parlants, cohérents avec le contrat ; commentaires qui expliquent le **pourquoi** ; pas de code mort/commenté ; constantes nommées (pas de « 99 » ou « 8 » magiques sans nom) ; imports propres ; docstring des services (entrées, sorties, exceptions).

### F. Tests (voir `controle-qualite-tests`)
Chaque `if` métier a un test ; cas d’erreur et de droits présents ; pas de test qui passe pour de mauvaises raisons.

### G. Compatibilité et exploitation
Migration relue et réversible ; réglages sensibles en variables d’environnement ; journalisation utile sans donnée personnelle ; OpenAPI à jour ; compatibilité du contrat.

## 4. Écrire de bons commentaires
- Précis : « `services.py:87` : le total est recalculé avec le prix envoyé par le client (`ligne["prix"]`) ; il faut lire `produit.prix` en base. Impact : un client malveillant peut vendre à 1 FCFA. Correctif : … »
- Gradués : préfixer `[Bloquant]`, `[Majeur]`, `[Mineur]`, `[Suggestion]`, `[Question]`.
- Constructifs : proposer un extrait de code ; reconnaître ce qui est bien fait.
- Ne pas bloquer sur du goût : si `ruff` l’accepte et que ce n’est pas dans les règles du projet, c’est au plus une suggestion.

## 5. Décision
- **REFUSÉ** : ≥ 1 bloquant ou majeur. - **APPROUVÉ AVEC RÉSERVES** : mineurs seulement (corriger sous 48 h). - **APPROUVÉ** : rien d’autre qu’éventuelles suggestions.
Après correction : revérifier **chaque** point signalé (pas seulement la partie modifiée) et relancer les tests.

## 6. Exemple de revue d’un extrait
```python
# apps/facturation/services.py (extrait soumis)
def creer_facture(user, espace, data):
    total = sum(l["prix"] * l["quantite"] for l in data["lignes"])          # [Bloquant] prix du client
    f = Facture.objects.create(espace=espace, numero=f"FAC-{Facture.objects.count()+1}", total=total)  # [Bloquant] numéro non sûr en concurrence + format faux + hors transaction
    for l in data["lignes"]:
        LigneFacture.objects.create(facture=f, produit_id=l["produit"], quantite=l["quantite"])   # [Majeur] produit non filtré par espace/actif → IDOR + N requêtes
    return f
```
Rapport attendu : 2 bloquants (prix client, numérotation), 1 majeur (portée du produit), 1 majeur (pas d’audit/idempotence), avec correctifs renvoyant à `04-REGLES-METIER.md` §3.
