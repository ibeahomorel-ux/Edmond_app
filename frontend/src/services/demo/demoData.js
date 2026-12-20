/* =========================================================
   DONNÉES DE DÉMONSTRATION
   Tout ce qui est « fictif » vit dans ce fichier : catalogues, espaces, chiffres du tableau de bord.
   En production, remplacer les fonctions de services/api.js par de vrais appels HTTP (fetch/axios).
   ========================================================= */
export const ALL_PRODUCTS = [
  { n: "Cocktail Maison", p: 5000, c: "Boissons", e: "🍹" }, { n: "Jus Naturel", p: 3000, c: "Boissons", e: "🍊" },
  { n: "Café Expresso", p: 2000, c: "Boissons", e: "☕" }, { n: "Brochette Mixte", p: 7000, c: "Plats", e: "🍢" },
  { n: "Eau Minérale", p: 1000, c: "Boissons", e: "💧" }, { n: "Coca-Cola", p: 1500, c: "Boissons", e: "🥤" },
  { n: "Smoothie Fruits", p: 4000, c: "Boissons", e: "🍓" }, { n: "Tarte Dessert", p: 4000, c: "Desserts", e: "🍰" },
  { n: "Salade Composée", p: 5500, c: "Plats", e: "🥗" }, { n: "Burger Maison", p: 6500, c: "Plats", e: "🍔" },
  { n: "Frites", p: 2500, c: "Autres", e: "🍟" }, { n: "Soupe du Jour", p: 3500, c: "Plats", e: "🍲" },
  { n: "Glace Vanille", p: 2500, c: "Desserts", e: "🍨" }, { n: "Bière locale", p: 2000, c: "Boissons", e: "🍺" },
  { n: "Pizza", p: 8000, c: "Plats", e: "🍕" }, { n: "Poisson grillé", p: 9000, c: "Plats", e: "🐟" },
  { n: "Crêpe", p: 3000, c: "Desserts", e: "🥞" }, { n: "Thé", p: 1500, c: "Boissons", e: "🍵" },
  { n: "Cacahuètes", p: 1000, c: "Autres", e: "🥜" }, { n: "Fruits frais", p: 3500, c: "Desserts", e: "🍉" },
  { n: "Vin rouge", p: 6000, c: "Boissons", e: "🍷" }, { n: "Sandwich", p: 4000, c: "Plats", e: "🥪" },
  { n: "Beignets", p: 1500, c: "Autres", e: "🍩" }, { n: "Brownie", p: 3000, c: "Desserts", e: "🍫" },
];

/* Réception : les « produits » sont des chambres numérotées, classées par standing */
const ROOMS = [];
[["Standard", 101, 10, 25000, "🛏️"], ["Confort", 201, 6, 35000, "🛋️"], ["Suite", 301, 4, 60000, "🛌"], ["VIP", 401, 4, 90000, "👑"]]
  .forEach(([c, n0, k, p, e]) => { for (let i = 0; i < k; i++) ROOMS.push({ n: c + " " + (n0 + i), p, c, e }); });


export const SPACES = {
  "reception": {
    label: "Réception", short: "réception", rooms: true, cats: ["Tous", "Standard", "Confort", "Suite", "VIP"], items: ROOMS,
    qty: "Nuits", unit: "nuits", plural: "chambres", search: "Rechercher une chambre…", add: "Ajoutez une chambre avec le bouton +",
    k1: ["Réservations", "réservations", 38], k2: ["Nuitées vendues", "nuitées", 50], topTitle: "Chambres les plus réservées",
    top: [["🛏️", "Standard 104", 18, 450000, 100], ["🛋️", "Confort 203", 12, 420000, 93], ["🛌", "Suite 302", 6, 360000, 80], ["👑", "VIP 402", 3, 270000, 60], ["🛏️", "Standard 107", 9, 225000, 50]],
    mix: [["Standard", 38], ["Confort", 30], ["Suite", 22], ["VIP", 10]],
  },
  "lounge-bar": {
    label: "Lounge-Bar", short: "lounge-bar", cats: ["Tous", "Boissons", "Desserts", "Autres"], items: ALL_PRODUCTS.filter((p) => p.c !== "Plats"),
    qty: "Qté", unit: "vendus", plural: "produits", search: "Rechercher un produit…", add: "Ajoutez un produit avec le bouton +",
    k1: ["Nombre de ventes", "ventes", 142], k2: ["Quantité vendue", "produits", 386], topTitle: "Produits les plus vendus",
    top: [["🍹", "Cocktail Maison", 54, 270000, 100], ["🍓", "Smoothie Fruits", 40, 160000, 59], ["🧃", "Jus Naturel", 48, 144000, 53], ["🥤", "Coca-Cola", 90, 135000, 50], ["☕", "Café Expresso", 38, 76000, 28]],
    mix: [["Boissons", 78], ["Desserts", 14], ["Autres", 8]],
  },
  "terrasse": {
    label: "Terrasse", short: "terrasse", cats: ["Tous", "Boissons", "Plats", "Desserts", "Autres"], items: ALL_PRODUCTS,
    qty: "Qté", unit: "vendus", plural: "produits", search: "Rechercher un produit…", add: "Ajoutez un produit avec le bouton +",
    k1: ["Nombre de ventes", "ventes", 142], k2: ["Quantité vendue", "produits", 386], topTitle: "Produits les plus vendus",
    top: [["🍢", "Brochette Mixte", 62, 434000, 100], ["🍔", "Burger Maison", 48, 312000, 72], ["🍹", "Cocktail Maison", 54, 270000, 62], ["🧃", "Jus Naturel", 48, 144000, 33], ["☕", "Café Expresso", 38, 76000, 18]],
    mix: [["Boissons", 42], ["Plats", 36], ["Desserts", 14], ["Autres", 8]],
  },
};

export const SERVEURS = ["Christian M.", "Aïcha B.", "Prince N."];
export const MODES = ["Espèces", "Mobile Money", "Carte"];
export const CLIENTS = ["Mireille Okemba", "Jean-Claude Ndinga", "Sandrine Mabiala", "Patrick Loemba", "Grâce Moukala", "Armand Tsiba"];
export const HIST_PRODUCTS = [["Cocktail Maison", 5000], ["Jus Naturel", 3000], ["Café Expresso", 2000], ["Brochette Mixte", 7000], ["Eau Minérale", 1000], ["Coca-Cola", 1500], ["Smoothie Fruits", 4000], ["Tarte Dessert", 4000]];

/* Série du chiffre d’affaires (valeurs fictives) */
export const REVENUE = {
  jour: { v: [1320000, 1180000, 1410000, 1290000, 1560200, 1600000, 1485000], d: "+11,2%" },
  semaine: { v: [8920000, 9340000, 9010000, 9760000, 9480000, 9845200], d: "+3,9%" },
  mois: { v: [38400000, 41200000, 39800000, 43100000, 41700000, 27650000], d: "+8,4%" },
};
export const KPI_REVENUE = 1485000;
