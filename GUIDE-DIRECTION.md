# Ajout de la page Direction — où va chaque fichier (architecture : components / services / styles)

## Nouveaux fichiers
| Fichier | Rôle |
|---|---|
| `src/components/direction/Direction.jsx` | Page complète (barre du haut, filtres, sections). Props : `user`, `onLogout` |
| `src/components/direction/useDirection.js` | Chargement selon les filtres, réponses tardives ignorées |
| `src/components/direction/Dropdown.jsx` | Menu de sélection réutilisable (filtre « Espace ») |
| `src/components/direction/DirectionFilters.jsx` · `DirectionKpis.jsx` · `RevenueChart.jsx` · `SpaceStats.jsx` · `StockTable.jsx` · `OccupancyDonut.jsx` · `DirectionSkeleton.jsx` | Sections de la page |
| `src/components/direction/meta.js` | Couleurs/icônes des espaces, périodes, contrôle des dates |
| `src/services/directionApi.js` | `tableauDeBord(filtres)` → `GET /direction/tableau-de-bord/` |
| `src/services/directionMappers.js` | JSON snake_case → modèle des composants |
| `src/services/demo/demoDirection.js` | Faux backend (mode démo), mêmes JSON que l'API |
| `src/styles/22-direction.css` | Tout le CSS + animations (préfixe `dr-`, racine `.ep-dir`) + carte d'accueil `space-dir` |

## Fichiers existants modifiés (petites retouches)
- `src/main.jsx` : `import "./styles/22-direction.css";` (après 21-admin.css)
- `src/icons.jsx` : ajout des exports `IcChart, IcWallet, IcReceipt, IcCart, IcInfo, IcDown, IcCheck, IcGrid`
- `src/components/Home.jsx` : prop `onDirection` + 4ᵉ carte « Espace direction » identique aux autres (classes `space`), grille via `cards-4` : 4 cartes sur une seule ligne pleine largeur dès 1100 px, 2 × 2 de 761 à 1099 px, 1 colonne sur mobile (règles dans `22-direction.css`, section 9)
- `src/components/Login.jsx` : textes propres à la Direction (`space.slug === "direction"`)
- `src/App.jsx` : écran `direction`, constante `DIRECTION`, titre SEO, déconnexion
- `src/services/demo/demoServer.js` : route `GET /direction/tableau-de-bord/` + rôle `directeur` à la connexion
- `API.md` : section « Direction »

## Points à ne pas oublier
1. L'ordre des CSS compte : `22-direction.css` en dernier.
2. Le backend doit autoriser uniquement le rôle `directeur` (403 sinon) — voir `docs/05-SECURITE.md` SEC-36 à SEC-39.
3. Mode réel : `VITE_API_MODE=http` ; rien d'autre à changer.
