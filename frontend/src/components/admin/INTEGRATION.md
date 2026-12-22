# Intégrer le module Administration dans un autre projet React

Ce dossier `admin/` est **un module autonome**. Il contient tout : composants, styles, animations, appels API, faux backend de démonstration et icônes. Il n'utilise **aucun** fichier du reste de l'application (ni CSS global, ni variables, ni composants, ni client HTTP).

## Règle n°1 : copier le dossier ENTIER, tel quel
Copier `src/admin/` → `<votre-projet>/src/admin/` (tous les fichiers, y compris `admin.css`, `demo.js`, `check.mjs`). **Ne pas copier fichier par fichier, ne pas renommer, ne pas fusionner, ne pas reclasser** dans vos propres dossiers `components/`, `styles/`, `services/`. C'est ce qui fait perdre le CSS et les animations.

## Étapes
1. **Dépendances** : `react`, `react-dom` (déjà chez vous) et `react-icons` (`npm i react-icons`). Rien d'autre.
2. **Brancher** (une seule ligne de code) :
   ```jsx
   import AdminApp from "./admin";          // index.jsx importe déjà admin.css
   // sur l'adresse /admin :
   const isAdminUrl = () => /\/admin\/?$/.test(location.pathname) || /^#\/admin\/?$/.test(location.hash);
   export default function App() { return isAdminUrl() ? <AdminApp /> : <VotreAppHabituelle />; }
   ```
   Avec React Router : `<Route path="/admin/*" element={<AdminApp />} />`.
3. **Hébergement** : l'adresse `/admin` doit renvoyer `index.html` (règle « fallback SPA » du serveur, ou `try_files … /index.html` sous Nginx). Sinon utiliser `/#/admin`.
4. **Mode données** (variables d'environnement Vite) :
   - `VITE_API_MODE` absent ou `demo` → faux backend intégré (aucun serveur, identifiant `admin`, mot de passe quelconque) ;
   - `VITE_API_MODE=http` + `VITE_API_URL=/api` → vrai backend Django (contrat : `API.md`, section « Administration »).
5. **Si vous avez déjà votre propre client HTTP** (JWT, cookies) : ne modifiez que la fin de `transport.js` (la constante `request`). Rien d'autre.
6. **Vérifier** : `node src/admin/check.mjs` doit afficher `✔ Module admin complet`.

## Ce qu'il ne faut PAS faire
- Déplacer ou fusionner `admin.css` dans votre CSS global, le « nettoyer », ou supprimer des `@keyframes adm-…` jugés « inutilisés ».
- Supprimer les classes `adm-…` ou la racine `<div className="ep-admin">` (c'est elle qui porte les variables de couleur et la portée du CSS).
- Remplacer `adm-btn`, `adm-dlg`, etc. par vos propres composants de boutons ou de fenêtres.
- Ajouter une règle globale `*{animation:none}` ou un reset qui désactive les transitions.
- Importer des fichiers hors du dossier `admin/` (`check.mjs` le détecte).

## Contrôle visuel après intégration (30 secondes)
1. `/admin` : fond lumineux léger, carte de connexion qui monte en douceur. Identifiants vides → la carte **vibre** et un message apparaît.
2. Après connexion : barre du haut qui descend, onglets qui glissent un à un, **lignes grises à reflet** (chargement) puis lignes qui glissent.
3. Onglet **Chambres** : changer le prix d'une catégorie → toutes ses chambres se **surlignent** 1 seconde.
4. Onglet **Connectés** : petit point vert qui pulse.
5. « Ajouter … » : la fenêtre apparaît avec un léger zoom, fond assombri.
Si un de ces points manque, l'intégration a perdu le CSS : recopier le dossier complet (règle n°1).

## Consigne prête à copier pour l'agent d'intégration
> Intègre le dossier `src/admin/` fourni **sans le modifier** : copie-le en entier au même emplacement dans le projet (tous les fichiers). Ne déplace aucun fichier, ne fusionne pas `admin.css` avec d'autres CSS, ne supprime aucune animation. Installe `react-icons`. Monte `<AdminApp />` (import depuis `./admin`) sur la route `/admin` seulement. Règle le fallback SPA pour `/admin`. Lance `node src/admin/check.mjs` : il doit afficher « ✔ Module admin complet ». Contrôle ensuite visuellement la liste de la section « Contrôle visuel » de `INTEGRATION.md`. Si le projet a son propre client HTTP, adapte uniquement `request` à la fin de `transport.js`.

## Contenu du dossier
| Fichier | Rôle |
|---|---|
| `index.jsx` | point d'entrée ; importe `admin.css` |
| `admin.css` | **tous** les styles et animations (préfixe `adm-`, portée `.ep-admin`) |
| `Admin.jsx` | connexion + barre + onglets |
| `AdminUsers.jsx`, `AdminSessions.jsx`, `AdminRooms.jsx`, `AdminProducts.jsx` | les 4 onglets |
| `UserDialog.jsx`, `CrudDialog.jsx`, `SkeletonRows.jsx`, `ErrorState.jsx` | fenêtres, squelettes, erreur |
| `useFlash.js`, `useSpaces.js` | surbrillance des lignes modifiées ; liste des espaces |
| `api.js`, `mappers.js`, `transport.js`, `errors.js` | accès aux données (JSON du backend → modèle d'interface) |
| `demo.js` | faux backend en mémoire (mêmes routes que Django) |
| `icons.js` | icônes (react-icons / Lucide) |
| `check.mjs` | contrôle d'intégrité du dossier |
