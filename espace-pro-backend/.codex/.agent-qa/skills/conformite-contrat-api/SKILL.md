---
name: conformite-contrat-api
description: Vérification de la conformité de l’API Django au contrat partagé avec le front React (docs/03-CONTRAT-API.md) et aux règles métier — clés JSON, types, codes HTTP, messages d’erreur, pagination, dates. À utiliser pour valider qu’une route livrée est utilisable telle quelle par le front.
---

# Conformité au contrat d’API

Le front React possède des **mappers** (`src/services/mappers.js`) qui lisent des clés précises. Une divergence casse l’interface sans erreur évidente. Ce skill vérifie route par route.

## 1. Procédure
1. Pour la route : ouvrir `docs/03-CONTRAT-API.md` (clés, exemple, erreurs) et `04-REGLES-METIER.md`.
2. Appeler la route réelle (jeu de données de test) avec `curl`/test API et comparer.
3. Remplir la fiche ci-dessous ; tout écart = remarque QA (clé manquante/renommée = **Bloquant**).

## 2. Fiche de contrôle (à copier par route)
```
Route : METHOD /chemin
[ ] Authentification et rôle conformes (matrice 04 §1)
[ ] Statut succès exact (200/201/204)
[ ] Clés JSON exactement celles du contrat (ni plus, ni moins) — noms français snake_case
[ ] Types : montants = entiers ; ids = entiers ; dates = ISO 8601 avec +01:00 ; null (et non "") là où le contrat dit null
[ ] Pagination : count/page/pages/results ; taille par défaut (produits 6, factures 10) et max 50 ; page hors bornes → dernière page
[ ] Liste de factures SANS lignes ; détail AVEC lignes, client{nom,telephone}, annulation{raison,date_iso}|null
[ ] Erreurs : {"erreur": "..."} en français, statut exact (400/401/403/404/409/429), messages de 04 §8
[ ] Filtres : q (numéro, # ignoré), date=all|today|yesterday, categorie (nom), periode=jour|semaine|mois
[ ] Ordre de tri conforme (factures : plus récentes d’abord ; produits : ordre puis nom)
[ ] En-têtes : Idempotency-Key honorée (création) ; X-Requested-With exigé (rafraichir, deconnexion)
[ ] OpenAPI (drf-spectacular) identique au contrat
```

## 3. Points d’attention propres au projet
- `GET /espaces/` et `GET /etablissement/` sont **publics** ; `categories` ne contient pas « Tous ».
- `type` ∈ {`chambres`, `produits`} ; `icone` ∈ {`reception`, `lounge`, `terrasse`, autre}.
- Création de facture : réponse = **même objet que le détail** ; rejeu d’une clé d’idempotence → **200** et même corps ; pour `chambres` nom + téléphone ≥ 8 chiffres.
- Une facture annulée : `statut:"annulee"` **et** `annulation` non nul ; une payée : `annulation:null`.
- Tableau de bord : 3 KPI (`chiffre_affaires`, `ventes`, `quantite`) avec `icone` ∈ {wallet, cart, package}, `variation` numérique (12.4), `serie` de 7 valeurs ; `repartition` ≤ 4 lignes, pourcentages entiers sommant 100 ; `evolution.variation` est un **texte** (`"+11,2%"`).
- Évolution : 7 / 6 / 6 points ; période sans vente = `valeur: 0` ; libellés conformes (« Lun », « S51 », « Déc. »).
- Les décimaux éventuels sont acceptés par le front en chaîne mais les montants doivent rester des entiers.

## 4. Test de conformité automatisé (à exiger)
`tests/contrat/test_conformite.py` : pour chaque route, comparer l’ensemble des clés et les types aux modèles de réponse du contrat (fichiers JSON d’exemple dans `tests/contrat/exemples/`, copiés de `03-CONTRAT-API.md`). La CI échoue sur toute divergence.
```python
def test_cles_exactes(reponse_json, exemple):
    def formes(o):
        if isinstance(o, dict):  return {k: formes(v) for k, v in o.items()}
        if isinstance(o, list):  return [formes(o[0])] if o else []
        return type(o).__name__
    assert formes(reponse_json) == formes(exemple)
```

## 5. Vérification croisée avec le front
Basculer le front en `VITE_API_MODE=http` et parcourir : connexion → catalogue (3 espaces) → vente (réception avec client, terrasse sans) → ticket → historique → annulation → tableau de bord. Toute erreur affichée « Chargement impossible » ou valeur `NaN`/`undefined` à l’écran = clé manquante ou mal typée.
