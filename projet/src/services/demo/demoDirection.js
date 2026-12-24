/* =========================================================
   FAUX BACKEND DE LA PAGE DIRECTION (mode démo)
   Répond à  GET /direction/tableau-de-bord/?periode=&du=&au=&espace=  avec le MÊME JSON que le backend Django (API.md).
   Données générées de façon déterministe (même période = mêmes chiffres). Ne jamais déployer en production.
   ========================================================= */
import { ApiError } from "../http";

const SP = [
  { slug: "reception", nom: "Réception", base: 640000, ticket: 38000 },
  { slug: "lounge-bar", nom: "Lounge-Bar", base: 430000, ticket: 6500 },
  { slug: "terrasse", nom: "Terrasse", base: 360000, ticket: 7200 },
];
const PROD = {
  "lounge-bar": [["Cocktail Maison", "Boissons", 14], ["Jus Naturel", "Boissons", 22], ["Café Expresso", "Boissons", 30], ["Eau Minérale", "Boissons", 40], ["Bière locale", "Boissons", 36], ["Burger Maison", "Plats", 12], ["Glace Vanille", "Desserts", 15], ["Cacahuètes", "Autres", 18]],
  terrasse: [["Jus Naturel", "Boissons", 18], ["Café Expresso", "Boissons", 24], ["Eau Minérale", "Boissons", 34], ["Bière locale", "Boissons", 42], ["Brochette Mixte", "Plats", 16], ["Poisson grillé", "Plats", 11], ["Glace Vanille", "Desserts", 12], ["Cacahuètes", "Autres", 20]],
};
const OCCUPATION = { disponibles: 7, occupees: 7, indisponibles: 1, total: 15, taux: 47 };

const hash = (s) => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967296; };
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const diff = (a, b) => Math.round((b - a) / 864e5);
const fm = (d, o) => d.toLocaleDateString("fr-FR", o);
const short = (d) => fm(d, { day: "numeric", month: "short" }).replace(".", "");
const long = (d) => fm(d, { day: "numeric", month: "short", year: "numeric" }).replace(/\./g, "");
const VALID = /^\d{4}-\d{2}-\d{2}$/;

const WK = [.85, .8, .85, .95, 1.15, 1.35, 1.2];
const daily = (sp, d) => Math.round(sp.base * WK[(d.getDay() + 6) % 7] * (.82 + hash(sp.slug + iso(d)) * .36));
const HRS = [8, 10, 12, 14, 16, 18, 20, 22];
const HW = { reception: [.2, .1, .14, .1, .08, .18, .12, .08], "lounge-bar": [.03, .05, .14, .1, .1, .22, .26, .1], terrasse: [.03, .06, .16, .12, .1, .2, .23, .1] };

function buckets(du, au) {   // découpage de l’axe horizontal : heures, jours ou semaines
  const n = diff(du, au) + 1;
  if (n === 1) return HRS.map((h, i) => ({ label: h + "h", long: "Aujourd’hui · " + h + "h–" + (h + 2) + "h", hour: i }));
  if (n <= 31) return Array.from({ length: n }, (_, i) => { const d = addDays(du, i); return { label: n <= 8 ? fm(d, { weekday: "short" }).replace(".", "") : String(d.getDate()), long: fm(d, { weekday: "long", day: "numeric", month: "long" }), from: d, to: d }; });
  const out = [];
  for (let s = 0; s < n; s += 7) { const a = addDays(du, s), b = addDays(du, Math.min(s + 6, n - 1)); out.push({ label: short(a), long: "Du " + short(a) + " au " + short(b), from: a, to: b }); }
  return out;
}
function amount(sp, b, today) {
  if (b.hour !== undefined) return Math.round(daily(sp, today) * HW[sp.slug][b.hour] * (.85 + hash(sp.slug + "h" + b.hour) * .3));
  let t = 0; for (let d = b.from; d <= b.to; d = addDays(d, 1)) t += daily(sp, d); return t;
}
function compute(du, au, espace, today) {
  const bs = buckets(du, au), days = diff(du, au) + 1, sel = SP.filter((s) => espace === "tous" || s.slug === espace);
  const evolution = bs.map((b) => ({ label: b.label, long: b.long, valeurs: Object.fromEntries(sel.map((s) => [s.slug, amount(s, b, today)])) }));
  const per = {};
  SP.forEach((s) => { const ca = bs.reduce((a, b) => a + amount(s, b, today), 0); per[s.slug] = { ca, nb: Math.max(1, Math.round(ca / s.ticket * (.92 + hash(s.slug + days) * .16))) }; });
  return { evolution, per };
}

/** Réponse de GET /direction/tableau-de-bord/  (voir API.md, section « Direction ») */
export function tableauDeBord(p = {}) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const espace = p.espace || "tous", per = p.periode || "semaine";
  if (espace !== "tous" && !SP.some((s) => s.slug === espace)) throw new ApiError("Espace inconnu.", 400);
  let du, au;
  if (per === "jour") du = au = today;
  else if (per === "semaine") { du = addDays(today, -6); au = today; }
  else if (per === "mois") { du = addDays(today, -29); au = today; }
  else if (per === "personnalisee") {
    if (!VALID.test(p.du || "") || !VALID.test(p.au || "")) throw new ApiError("Choisissez une date de début et une date de fin.", 400);
    du = parse(p.du); au = parse(p.au);
    if (du > au) throw new ApiError("La date de début doit précéder la date de fin.", 400);
    if (au > today) throw new ApiError("La date de fin ne peut pas être dans le futur.", 400);
    if (diff(du, au) > 365) throw new ApiError("La période ne peut pas dépasser un an.", 400);
  } else throw new ApiError("Période inconnue.", 400);

  const n = diff(du, au) + 1, pdu = addDays(du, -n), pau = addDays(du, -1);
  const cur = compute(du, au, espace, today), prev = compute(pdu, pau, espace, today);
  const keys = espace === "tous" ? SP.map((s) => s.slug) : [espace];
  const tot = (c) => keys.reduce((a, k) => a + c.per[k].ca, 0), nbf = (c) => keys.reduce((a, k) => a + c.per[k].nb, 0);
  const v = (a, b) => (b ? Math.round((a - b) / b * 1000) / 10 : 0);
  const ca = tot(cur), nb = nbf(cur), pca = tot(prev), pnb = nbf(prev), pm = Math.round(ca / nb), ppm = Math.round(pca / pnb);
  const total = SP.reduce((a, s) => a + cur.per[s.slug].ca, 0);

  const stock = [];
  (espace === "tous" ? ["lounge-bar", "terrasse"] : espace === "reception" ? [] : [espace]).forEach((sl) => PROD[sl].forEach(([nom, cat, rate]) => {
    const vendu = Math.round(rate * n * (.75 + hash(sl + nom + "v" + n) * .5));
    stock.push({ espace: sl, produit: nom, categorie: cat, recu: Math.round(vendu * (.85 + hash(sl + nom + "r" + n) * .6)), vendu, disponible: Math.round(hash(sl + nom + "d") * 46) });
  }));
  stock.sort((a, b) => b.vendu - a.vendu);

  return {
    periode: { cle: per, libelle: n === 1 ? long(du) : short(du) + " – " + long(au), du: iso(du), au: iso(au), precedente: n === 1 ? long(pdu) : short(pdu) + " – " + long(pau) },
    espace,
    ca: { total: ca, precedent: pca, variation: v(ca, pca), spark: cur.evolution.map((e) => Object.values(e.valeurs).reduce((a, b) => a + b, 0)) },
    factures: { nombre: nb, precedent: pnb, variation: v(nb, pnb) },
    panier_moyen: { valeur: pm, precedent: ppm, variation: v(pm, ppm) },
    par_espace: SP.map((s) => ({ slug: s.slug, nom: s.nom, ca: cur.per[s.slug].ca, nb_factures: cur.per[s.slug].nb, part: total ? Math.round(cur.per[s.slug].ca / total * 1000) / 10 : 0, variation: v(cur.per[s.slug].ca, prev.per[s.slug].ca) })),
    evolution: cur.evolution,
    stock,
    occupation: espace === "tous" || espace === "reception" ? OCCUPATION : null,
  };
}
