# Espace Pro – application React

Même interface, mêmes animations et mêmes pages que la maquette HTML (accueil, connexion, facturation, tableau de bord, historique, ticket 80 mm, annulation de facture), transformées en application React (Vite).

## Démarrer
```bash
npm install
npm run dev        # développement : http://localhost:5173
npm run build      # production : dossier dist/
```

## Structure
```
src/
  main.jsx                 point d’entrée + import des feuilles de style (ordre important)
  App.jsx                  écrans (accueil → connexion → application), SEO des titres, ticket
  styles/                  CSS d’origine découpé en 17 fichiers (+ 00-react.css)
  assets/                  logo
  services/api.js          fonctions appelées par les composants (une par route)
  services/http.js         transport HTTP (CSRF, session/jeton, erreurs)
  services/mappers.js      JSON du backend → modèle de l’interface
  services/demo/           faux backend de démonstration (mêmes routes et JSON que Django)
  context.jsx              établissement + espaces reçus du backend
  components/              Home, Login, Shell (barre latérale + haut), Facturation,
                           Dashboard, Historique, CancelDialog, InvoiceView, Receipt, Counter
```

## Page cachée d’administration
Le module est **autonome** dans `src/admin/` (composants, `admin.css` avec toutes les animations, API, démo). Pour le réutiliser dans un autre projet : copier **le dossier entier** et suivre `src/admin/INTEGRATION.md` (contrôle : `node src/admin/check.mjs`).

Tapez `/admin` dans l’adresse (ex. `https://votre-domaine/admin`) : connexion administrateur, gestion des utilisateurs (rôle, accès aux espaces, droit d’annuler les factures) et liste des connectés. En démo : identifiant `admin`, mot de passe quelconque. Avec un hébergement statique, configurez le « fallback » vers `index.html` (sinon utilisez `/#/admin`). Contrat : voir `API.md`, section « Administration ».

## Brancher le backend Django
Toutes les données métier passent par `src/services/api.js`. Deux modes, choisis avec `.env.local` (voir `.env.example`) :
- `VITE_API_MODE=demo` (défaut) : faux backend intégré (`src/services/demo/`), aucun serveur nécessaire.
- `VITE_API_MODE=http` : appels réels vers Django (`VITE_API_URL`, `/api` par défaut, avec proxy Vite vers `127.0.0.1:8000`).

**`API.md` liste les données qui viennent du backend, les routes à créer et le JSON attendu.** Le mode démo répond aux mêmes routes.
Les erreurs réseau/serveur s’affichent dans l’interface avec un bouton « Réessayer » ; une réponse 401 ramène à la connexion.

## Comportements à connaître
- Mode démo : tout identifiant et mot de passe non vides sont acceptés ; les factures vivent en mémoire (perdues au rechargement).
- « Imprimer la facture » enregistre la facture sur le serveur puis ouvre le ticket 80 mm ; au retour, la caisse repart vide (pas de doublon).
- La barre latérale réduite est mémorisée (localStorage).

## Icônes
Les icônes viennent de la bibliothèque **Lucide** via `react-icons` (`npm install` la télécharge). Elles sont toutes
centralisées dans `src/icons.jsx` : pour changer une icône, modifiez l’import à cet endroit
(catalogue : https://react-icons.github.io/react-icons/icons/lu/). Les icônes de produits sont associées au nom du produit
(`ProductIcon`), celles des chambres au standing.
