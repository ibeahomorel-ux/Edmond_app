/* =========================================================
   FAUX BACKEND (mode démo, VITE_API_MODE=demo)
   Répond aux MÊMES routes et avec les MÊMES JSON que le backend Django décrit dans API.md.
   Sert à développer l’interface sans serveur ; ne jamais le déployer en production.
   ========================================================= */
import { ApiError } from "../http";
import { SPACES, SERVEURS, MODES, CLIENTS, REVENUE, KPI_REVENUE } from "./demoData";
import { tableauDeBord } from "./demoDirection";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion:reduce)").matches;

const ETABLISSEMENT = { nom: "Hôtel Edmond", slogan: "Service d’exception", adresse: "Brazzaville, Congo", ville: "Brazzaville", telephone: "" };
const ESPACES = [
  { slug: "reception", nom: "Réception", nom_court: "réception", titre: "Espace réception", icone: "reception", type: "chambres", description: "Enregistrez les séjours, facturez les chambres et suivez les réservations.", categories: ["Standard", "Confort", "Suite", "VIP"] },
  { slug: "lounge-bar", nom: "Lounge-Bar", nom_court: "lounge-bar", titre: "Espace lounge-bar", icone: "lounge", type: "produits", description: "Saisissez les consommations du lounge-bar et éditez vos tickets en un clic.", categories: ["Boissons", "Desserts", "Autres"] },
  { slug: "terrasse", nom: "Terrasse", nom_court: "terrasse", titre: "Espace terrasse", icone: "terrasse", type: "produits", description: "Gérez les commandes de la terrasse, encaissez et imprimez les factures.", categories: ["Boissons", "Plats", "Desserts", "Autres"] },
  { slug: "direction", nom: "Direction", nom_court: "direction", titre: "Espace direction", icone: "direction", type: "direction", description: "Consultez le chiffre d’affaires global, les ventes par espace et l’occupation des chambres.", categories: [] },
];

/* ---------- Produits (ids stables) ---------- */
const PRODUITS = {};
Object.entries(SPACES).forEach(([slug, c], si) => { PRODUITS[slug] = c.items.map((p, i) => ({ id: (si + 1) * 1000 + i, nom: p.n, prix: p.p, categorie: p.c })); });

/* ---------- Factures ---------- */
const NOW0 = new Date();
const STORE = {};
let nextNo = 483;
const numero = (id) => "FAC-2026-" + String(id).padStart(4, "0");
const HIST = [["Cocktail Maison", 5000], ["Jus Naturel", 3000], ["Café Expresso", 2000], ["Brochette Mixte", 7000], ["Eau Minérale", 1000], ["Coca-Cola", 1500], ["Smoothie Fruits", 4000], ["Tarte Dessert", 4000]];
function build(slug) {
  const room = SPACES[slug].rooms, P = PRODUITS[slug].map((p) => [p.nom, p.prix]), LN = room ? 1 : 2, SP = room ? 2 : 3;
  return Array.from({ length: 248 }, (_, i) => {
    const r = (k) => (i * 7919 + k * 104729) % 97, s = r(2) % P.length;
    const lignes = Array.from({ length: LN + (r(1) % SP) }, (_, k) => { const [nom, prix] = P[(s + k) % P.length]; return { nom, prix, quantite: 1 + (r(k + 9) % 4 === 0 ? 1 : 0) }; });
    return { id: 482 - i, numero: numero(482 - i), date_iso: new Date(NOW0 - i * 95 * 60000).toISOString(), statut: "payee", annulation: null,
      client: { nom: CLIENTS[r(8) % 6], telephone: "06 " + (100 + r(10) * 9) + " " + (10 + (r(11) % 90)) + " " + (10 + (r(12) % 90)) },
      serveur: SERVEURS[r(5) % 3], table: room ? null : String(1 + (r(7) % 12)).padStart(2, "0"), mode_reglement: MODES[r(6) % 3],
      lignes, total: lignes.reduce((a, l) => a + l.prix * l.quantite, 0) };
  });
}
const store = (slug) => (STORE[slug] ??= build(slug));
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const page = (list, p, taille) => { const pages = Math.max(1, Math.ceil(list.length / taille)), pg = Math.min(Math.max(1, p), pages); return { count: list.length, page: pg, pages, results: list.slice((pg - 1) * taille, pg * taille) }; };

/* ---------- Tableau de bord ---------- */
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function dashboard(slug) {
  const c = SPACES[slug];
  return {
    kpis: [
      { cle: "chiffre_affaires", icone: "wallet", libelle: "Chiffre d’affaires", valeur: KPI_REVENUE, unite: "FCFA", variation: 12.4, comparaison: "vs hier", serie: [3, 5, 4, 6, 5, 7, 8] },
      { cle: "ventes", icone: "cart", libelle: c.k1[0], valeur: c.k1[2], unite: c.k1[1], variation: 8.2, comparaison: "vs hier", serie: [4, 3, 5, 4, 6, 5, 7] },
      { cle: "quantite", icone: "package", libelle: c.k2[0], valeur: c.k2[2], unite: c.k2[1], variation: 6.7, comparaison: "vs hier", serie: [3, 4, 4, 5, 5, 6, 6] },
    ],
    top: { titre: c.topTitle, unite: c.unit, lignes: c.top.map(([, nom, quantite, montant, pourcentage]) => ({ nom, quantite, montant, pourcentage })) },
    repartition: { total: KPI_REVENUE, lignes: c.mix.map(([libelle, pourcentage]) => ({ libelle, pourcentage, montant: Math.round(KPI_REVENUE * pourcentage / 100) })) },
  };
}
function evolution(periode) {
  const r = REVENUE[periode]; if (!r) throw new ApiError("Période invalide.", 400);
  const n = r.v.length, today = new Date();
  const day = (i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1 - i));
  const week = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
  const points = r.v.map((valeur, i) => {
    if (periode === "jour") { const d = day(i); return { valeur, libelle: cap(d.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")), libelle_long: cap(d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })) }; }
    if (periode === "semaine") { const w = week(new Date(today - (n - 1 - i) * 7 * 864e5)); return { valeur, libelle: "S" + w, libelle_long: "Semaine " + w }; }
    const d = new Date(today.getFullYear(), today.getMonth() - (n - 1 - i), 1);
    return { valeur, libelle: cap(d.toLocaleDateString("fr-FR", { month: "short" })), libelle_long: cap(d.toLocaleDateString("fr-FR", { month: "long" })) + (i === n - 1 ? " (en cours)" : "") };
  });
  const lib = periode === "jour" ? `7 derniers jours (${day(0).getDate()} – ${day(n - 1).getDate()} ${day(n - 1).toLocaleDateString("fr-FR", { month: "short" })})` : periode === "semaine" ? "6 dernières semaines" : "6 derniers mois";
  return { periode_libelle: lib, variation: r.d, points };
}

/* ---------- Session démo (persistée en sessionStorage pour tester F5 / accès direct) ---------- */
const DEMO_SESSION_KEY = "ep-demo-session";
const readDemoSession = () => {
  try {
    const raw = sessionStorage.getItem(DEMO_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
};
const writeDemoSession = (session) => {
  try {
    if (session) sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(DEMO_SESSION_KEY);
  } catch { /* stockage indisponible */ }
};

/* ---------- Routeur : même URL que le backend ---------- */
const ROUTES = [
  ["GET", /^\/etablissement\/$/, 150, () => ETABLISSEMENT],
  ["GET", /^\/espaces\/$/, 200, () => ESPACES],
  ["GET", /^\/auth\/session\/$/, 80, () => {
    const s = readDemoSession();
    if (!s) throw new ApiError("Session expirée. Reconnectez-vous.", 401);
    return s;
  }],
  ["POST", /^\/auth\/connexion\/$/, 800, (m, { body }) => {
    if (!body.identifiant?.trim() || !body.mot_de_passe) throw new ApiError("Saisissez votre identifiant et votre mot de passe.", 400);
    const isDir = body.espace === "direction";
    const session = {
      utilisateur: {
        id: 1,
        nom: body.identifiant.trim(),
        role: isDir ? "directeur" : "gerant",
        peut_annuler_factures: !isDir,
      },
      espace: isDir ? null : body.espace,
    };   // démo : tout identifiant non vide est accepté
    writeDemoSession(session);
    return session;
  }],
  ["POST", /^\/auth\/deconnexion\/$/, 50, () => { writeDemoSession(null); return null; }],
  ["GET", /^\/espaces\/([\w-]+)\/produits\/$/, 450, (m, { params }) => {
    const q = (params.q || "").toLowerCase(), taille = +params.taille || 6;
    return page(PRODUITS[m[1]].filter((p) => (!params.categorie || p.categorie === params.categorie) && p.nom.toLowerCase().includes(q)), +params.page || 1, taille);
  }],
  ["GET", /^\/espaces\/([\w-]+)\/factures\/$/, 450, (m, { params }) => {
    const q = (params.q || "").toLowerCase().replace(/^#/, ""), y = new Date(NOW0 - 864e5);
    const list = store(m[1]).filter((f) => f.numero.toLowerCase().includes(q))
      .filter((f) => !params.date || params.date === "all" || (params.date === "today" ? sameDay(new Date(f.date_iso), NOW0) : sameDay(new Date(f.date_iso), y)))
      .map(({ id, numero, date_iso, total, statut }) => ({ id, numero, date_iso, total, statut }));   // la liste n’a pas les lignes
    return page(list, +params.page || 1, +params.taille || 10);
  }],
  ["GET", /^\/espaces\/([\w-]+)\/factures\/(\d+)\/$/, 250, (m) => {
    const f = store(m[1]).find((x) => x.id === +m[2]); if (!f) throw new ApiError("Facture introuvable.", 404); return f;
  }],
  ["POST", /^\/espaces\/([\w-]+)\/factures\/$/, 500, (m, { body }) => {
    const prods = PRODUITS[m[1]], room = SPACES[m[1]].rooms;
    if (!body.lignes?.length) throw new ApiError("La facture est vide.", 400);
    if (room && !body.client?.nom?.trim()) throw new ApiError("Le nom du client est obligatoire.", 400);
    if (room && (body.client?.telephone || "").replace(/\D/g, "").length < 8) throw new ApiError("Numéro de téléphone invalide.", 400);
    const lignes = body.lignes.map((l) => { const p = prods.find((x) => x.id === l.produit); if (!p) throw new ApiError("Produit inconnu.", 400); return { nom: p.nom, prix: p.prix, quantite: l.quantite }; });
    const id = nextNo++, f = { id, numero: numero(id), date_iso: new Date().toISOString(), statut: "payee", annulation: null,
      client: { nom: room ? body.client.nom.trim() : "Client passage", telephone: room ? body.client.telephone.trim() : "" },
      serveur: "—", table: null, mode_reglement: "Espèces", lignes, total: lignes.reduce((a, l) => a + l.prix * l.quantite, 0) };
    store(m[1]).unshift(f); return f;
  }],
  ["POST", /^\/espaces\/([\w-]+)\/factures\/(\d+)\/annuler\/$/, 350, (m, { body }) => {
    const f = store(m[1]).find((x) => x.id === +m[2]); if (!f) throw new ApiError("Facture introuvable.", 404);
    if (f.statut === "annulee") throw new ApiError("Cette facture est déjà annulée.", 409);
    if (!body.raison?.trim()) throw new ApiError("La raison de l’annulation est obligatoire.", 400);
    f.statut = "annulee"; f.annulation = { raison: body.raison.trim(), date_iso: new Date().toISOString() }; return f;
  }],
  ["GET", /^\/espaces\/([\w-]+)\/tableau-de-bord\/$/, 900, (m) => dashboard(m[1])],
  ["GET", /^\/direction\/tableau-de-bord\/$/, 700, (m, { params }) => tableauDeBord(params)],   // page Direction (rôle directeur)
  ["GET", /^\/espaces\/([\w-]+)\/tableau-de-bord\/evolution\/$/, 450, (m, { params }) => evolution(params.periode || "jour")],
];

export async function demoRequest(method, path, opts = {}) {
  for (const [meth, re, ms, fn] of ROUTES) {
    const m = meth === method && path.match(re);
    if (!m) continue;
    if (!reduced) await wait(ms);
    return JSON.parse(JSON.stringify(fn(m, { params: opts.params || {}, body: opts.body || {} }) ?? null));   // copie : comme une vraie réponse JSON
  }
  throw new ApiError("Route inconnue : " + method + " " + path, 404);
}
