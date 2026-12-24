/* Direction : JSON du backend (clés en français, snake_case) → modèle utilisé par les composants. */
const n = (v) => (v == null ? 0 : Number(v));   // Django REST renvoie parfois les décimaux en chaîne : "25000.00"

const evol = (j) => ({ n: n(j.total ?? j.valeur ?? j.nombre), prev: n(j.precedent), var: n(j.variation) });

/** Tableau de bord : { periode, espace, ca:{n,prev,var,spark}, factures, panier, parEspace[], evolution[], stock[], occupation|null } */
export const toTableauDeBord = (j) => {
  const parEspace = (j.par_espace || []).map((s) => ({ slug: s.slug, nom: s.nom, ca: n(s.ca), nb: n(s.nb_factures), part: n(s.part), variation: n(s.variation) }));
  return {
    periode: { cle: j.periode.cle, libelle: j.periode.libelle, du: j.periode.du, au: j.periode.au },
    espace: j.espace,
    ca: { ...evol(j.ca), spark: (j.ca.spark || []).map(n) },
    factures: evol(j.factures),
    panier: evol(j.panier_moyen),
    parEspace,
    evolution: (j.evolution || []).map((e) => ({ label: e.label, long: e.long, valeurs: Object.fromEntries(Object.entries(e.valeurs || {}).map(([k, v]) => [k, n(v)])) })),
    stock: (j.stock || []).map((r) => ({ espace: r.espace, produit: r.produit, categorie: r.categorie, recu: n(r.recu), vendu: n(r.vendu), dispo: n(r.disponible) })),
    occupation: j.occupation ? { disponibles: n(j.occupation.disponibles), occupees: n(j.occupation.occupees), indisponibles: n(j.occupation.indisponibles), total: n(j.occupation.total), taux: n(j.occupation.taux) } : null,
  };
};
