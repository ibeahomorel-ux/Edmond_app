/* =========================================================
   MAPPERS : JSON du backend (clés en français, snake_case) → modèle utilisé par les composants.
   Si le backend change un nom de champ, c’est ICI et nulle part ailleurs qu’on l’adapte.
   Chaque fonction accepte aussi une forme paginée DRF {count, next, previous, results}.
   ========================================================= */
const date = (iso) => (iso ? new Date(iso) : null);
const n = (v) => (v == null ? 0 : Number(v));   // Django REST renvoie parfois les décimaux en chaîne : "25000.00"

export const ICONES_ESPACE = ["reception", "lounge", "terrasse"];
export const ROLES = { caissier: "Caissier", gerant: "Gérant", directeur: "Directeur", admin: "Administrateur" };

/** Établissement : { nom, slogan, adresse, ville, telephone } */
export const toEtablissement = (j) => ({ nom: j.nom, slogan: j.slogan || "", adresse: j.adresse || "", ville: j.ville || "", telephone: j.telephone || "" });

/** Espace de travail. type = "chambres" (réception), "produits" (bar, terrasse) ou "direction". Les libellés sont déduits du type. */
export function toEspace(j) {
  const rooms = j.type === "chambres";
  const isDirection = j.type === "direction" || j.slug === "direction";
  return {
    slug: j.slug, label: j.nom, short: j.nom_court || j.nom.toLowerCase(), titre: j.titre || "Espace " + j.nom.toLowerCase(),
    description: j.description || "", icone: j.icone || "", type: j.type || "produits", rooms, isDirection,
    cats: ["Tous", ...(j.categories || [])],
    qty: rooms ? "Nuits" : "Qté", plural: rooms ? "chambres" : "produits",
    search: rooms ? "Rechercher une chambre…" : "Rechercher un produit…",
    add: rooms ? "Ajoutez une chambre avec le bouton +" : "Ajoutez un produit avec le bouton +",
  };
}

/** Page de résultats : { total, pages, page, items } — « pages » est recalculé si le backend ne le renvoie pas */
export function toPage(j, map, taille) {
  const results = Array.isArray(j) ? j : j.results;
  const total = Array.isArray(j) ? j.length : j.count;
  return { total, page: j.page ?? 1, pages: j.pages ?? Math.max(1, Math.ceil(total / taille)), items: results.map(map) };
}

/** Produit ou chambre : { id, nom, prix, categorie } */
export const toProduit = (j) => ({ id: j.id, n: j.nom, p: n(j.prix), c: j.categorie || "" });

/** Facture (liste ou détail). La liste n’a ni lignes ni client : ils arrivent avec le détail. */
export const toFacture = (j) => ({
  id: j.id, numero: j.numero, date: date(j.date_iso), total: n(j.total), statut: j.statut,
  client: j.client?.nom || "", tel: j.client?.telephone || "",
  serveur: j.serveur || "", table: j.table || "", mode: j.mode_reglement || "",
  lignes: (j.lignes || []).map((l) => ({ n: l.nom, q: n(l.quantite), p: n(l.prix) })),
  annulation: j.statut === "annulee" && j.annulation ? { raison: j.annulation.raison, date: date(j.annulation.date_iso) } : null,
});

/** Tableau de bord */
export const toTableauDeBord = (j) => ({
  kpis: j.kpis.map((k) => ({ key: k.cle, ico: k.icone, label: k.libelle, value: n(k.valeur), suffix: k.unite ? " " + k.unite : "", variation: k.variation, comparaison: k.comparaison || "vs hier", spark: k.serie?.length ? k.serie.map(n) : [0, 0] })),
  top: { titre: j.top.titre, unite: j.top.unite, lignes: j.top.lignes.map((l) => ({ nom: l.nom, quantite: n(l.quantite), montant: n(l.montant), pct: n(l.pourcentage) })) },
  repartition: { total: n(j.repartition.total), lignes: j.repartition.lignes.map((l) => ({ nom: l.libelle, pct: n(l.pourcentage), montant: n(l.montant) })) },
});

/** Courbe du chiffre d’affaires */
export const toEvolution = (j) => ({
  periode: j.periode_libelle, variation: j.variation,
  points: j.points.map((p) => ({ court: p.libelle, long: p.libelle_long || p.libelle, valeur: n(p.valeur) })),
});
