/* =========================================================
   FAUX BACKEND DU MODULE ADMIN (mode démo, VITE_API_MODE=demo ou absent)
   Mêmes routes et mêmes JSON que le backend Django (API.md). Données en mémoire. Ne jamais déployer en production.
   ========================================================= */
import { ApiError } from "../http";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion:reduce)").matches;
const ESPACES = [{ slug: "reception", nom: "Réception" }, { slug: "lounge-bar", nom: "Lounge-Bar" }, { slug: "terrasse", nom: "Terrasse" }];

/* ---------- Administration : utilisateurs et sessions (démo, en mémoire) ---------- */
const mn = (m) => new Date(Date.now() - m * 60000).toISOString();
const USERS = [
  { id: 1, nom: "Administrateur", identifiant: "admin", role: "admin", espaces: [], peut_annuler_factures: false, actif: true, derniere_connexion_iso: mn(2) },
  { id: 2, nom: "Christian M.", identifiant: "christian", role: "receptionniste", espaces: ["reception"], peut_annuler_factures: false, actif: true, derniere_connexion_iso: mn(35) },
  { id: 3, nom: "Marie K.", identifiant: "marie", role: "commercial", espaces: ["lounge-bar"], peut_annuler_factures: true, actif: true, derniere_connexion_iso: mn(12) },
  { id: 4, nom: "Patrick N.", identifiant: "patrick", role: "commercial", espaces: ["terrasse", "lounge-bar"], peut_annuler_factures: false, actif: true, derniere_connexion_iso: mn(180) },
  { id: 5, nom: "Directeur Edmond", identifiant: "directeur", role: "directeur", espaces: [], peut_annuler_factures: false, actif: false, derniere_connexion_iso: mn(4000) },
];
let SESSIONS = [
  { id: 11, utilisateur: { id: 3, nom: "Marie K.", role: "commercial" }, espace: "lounge-bar", debut_iso: mn(95), derniere_activite_iso: mn(1) },
  { id: 12, utilisateur: { id: 2, nom: "Christian M.", role: "receptionniste" }, espace: "reception", debut_iso: mn(210), derniere_activite_iso: mn(6) },
  { id: 13, utilisateur: { id: 1, nom: "Administrateur", role: "admin" }, espace: null, debut_iso: mn(2), derniere_activite_iso: mn(0) },
];
let nextUser = 6;
const ROLES = ["receptionniste", "commercial", "directeur", "admin"], SLUGS = ESPACES.map((e) => e.slug);
function checkUser(b, id) {
  if (!b.nom?.trim()) throw new ApiError("Le nom est obligatoire.", 400);
  if (!/^[a-z0-9._-]{3,30}$/.test(b.identifiant || "")) throw new ApiError("Identifiant invalide : 3 à 30 caractères (minuscules, chiffres, . _ -).", 400);
  if (USERS.some((u) => u.identifiant === b.identifiant && u.id !== id)) throw new ApiError("Cet identifiant est déjà utilisé.", 409);
  if (!ROLES.includes(b.role)) throw new ApiError("Rôle invalide.", 400);
  if (b.mot_de_passe !== undefined && b.mot_de_passe.length < 10) throw new ApiError("Le mot de passe doit contenir au moins 10 caractères.", 400);
  const espaces = (b.espaces || []).filter((s) => SLUGS.includes(s));
  if (["receptionniste", "commercial"].includes(b.role) && !espaces.length) throw new ApiError("Choisissez au moins un espace pour cet utilisateur.", 400);
  const op = ["receptionniste", "commercial"].includes(b.role);
  return { nom: b.nom.trim(), identifiant: b.identifiant, role: b.role, espaces: op ? espaces : [], peut_annuler_factures: op && !!b.peut_annuler_factures, actif: b.actif !== false };
}

/* ---------- Administration : chambres et produits (démo, en mémoire) ---------- */
let CAT_CH = [{ id: 1, nom: "Standard", prix_nuit: 25000 }, { id: 2, nom: "Confort", prix_nuit: 35000 }, { id: 3, nom: "Suite", prix_nuit: 60000 }, { id: 4, nom: "VIP", prix_nuit: 90000 }];
let CHAMBRES = [...[101, 102, 103, 104, 105, 106].map((n) => [n, 1]), ...[201, 202, 203, 204, 205].map((n) => [n, 2]), ...[301, 302, 303].map((n) => [n, 3]), [401, 4]]
  .map(([n, c], i) => ({ id: i + 1, numero: String(n), categorie: c, disponible: true }));
let CAT_PR = [{ id: 1, nom: "Boissons" }, { id: 2, nom: "Plats" }, { id: 3, nom: "Desserts" }, { id: 4, nom: "Autres" }];
let PRODUITS_ADM = [["Cocktail Maison", 1, 3500, ["lounge-bar"]], ["Jus Naturel", 1, 1500, ["lounge-bar", "terrasse"]], ["Café Expresso", 1, 1000, ["lounge-bar", "terrasse"]], ["Eau Minérale", 1, 500, ["lounge-bar", "terrasse"]],
  ["Bière locale", 1, 1500, ["terrasse", "lounge-bar"]], ["Brochette Mixte", 2, 4500, ["terrasse"]], ["Poisson grillé", 2, 6000, ["terrasse"]], ["Burger Maison", 2, 5000, ["lounge-bar"]], ["Glace Vanille", 3, 2000, ["lounge-bar", "terrasse"]], ["Cacahuètes", 4, 500, ["lounge-bar", "terrasse"]]]
  .map(([nom, categorie, prix, espaces], i) => ({ id: i + 1, nom, categorie, prix, espaces, actif: true }));
const nid = { cc: 5, ch: 100, cp: 5, pr: 100 };
const nom = (b) => { const v = (b.nom || "").trim(); if (!v) throw new ApiError("Le nom est obligatoire.", 400); return v; };
const prix = (v, lib) => { if (!Number.isInteger(v) || v <= 0) throw new ApiError(lib + " : indiquez un prix entier supérieur à 0.", 400); return v; };
const dup = (list, v, id) => { if (list.some((x) => x.nom.toLowerCase() === v.toLowerCase() && x.id !== id)) throw new ApiError("Ce nom existe déjà.", 409); };
const outCC = (c) => ({ ...c, nb_chambres: CHAMBRES.filter((r) => r.categorie === c.id).length });
const outCh = (r) => { const c = CAT_CH.find((x) => x.id === r.categorie); return { id: r.id, numero: r.numero, categorie: { id: c.id, nom: c.nom }, prix_nuit: c.prix_nuit, disponible: r.disponible }; };
const outCP = (c) => ({ ...c, nb_produits: PRODUITS_ADM.filter((p) => p.categorie === c.id).length });
const outPr = (p) => { const c = CAT_PR.find((x) => x.id === p.categorie); return { ...p, categorie: { id: c.id, nom: c.nom } }; };
const checkChambre = (b, id) => {
  const numero = (b.numero || "").trim(); if (!numero) throw new ApiError("Le numéro de la chambre est obligatoire.", 400);
  if (CHAMBRES.some((r) => r.numero === numero && r.id !== id)) throw new ApiError("Ce numéro de chambre existe déjà.", 409);
  if (!CAT_CH.some((c) => c.id === b.categorie)) throw new ApiError("Catégorie inconnue.", 400);
  return { numero, categorie: b.categorie };
};
const checkProduit = (b) => {
  const n = nom(b); if (!CAT_PR.some((c) => c.id === b.categorie)) throw new ApiError("Catégorie inconnue.", 400);
  const espaces = (b.espaces || []).filter((s) => ["lounge-bar", "terrasse"].includes(s)); if (!espaces.length) throw new ApiError("Choisissez au moins un espace de vente.", 400);
  return { nom: n, categorie: b.categorie, prix: prix(b.prix, "Produit"), espaces, actif: b.actif !== false };
};
const CATALOGUE_ROUTES = [
  ["GET", /^\/admin-api\/categories-chambres\/$/, 250, () => CAT_CH.map(outCC)],
  ["POST", /^\/admin-api\/categories-chambres\/$/, 400, (m, { body }) => { const n = nom(body); dup(CAT_CH, n); const c = { id: nid.cc++, nom: n, prix_nuit: prix(body.prix_nuit, "Catégorie") }; CAT_CH.push(c); return outCC(c); }],
  ["PATCH", /^\/admin-api\/categories-chambres\/(\d+)\/$/, 350, (m, { body }) => { const c = CAT_CH.find((x) => x.id === +m[1]); if (!c) throw new ApiError("Catégorie introuvable.", 404); const n = nom(body); dup(CAT_CH, n, c.id); c.nom = n; c.prix_nuit = prix(body.prix_nuit, "Catégorie"); return outCC(c); }],
  ["DELETE", /^\/admin-api\/categories-chambres\/(\d+)\/$/, 300, (m) => { if (CHAMBRES.some((r) => r.categorie === +m[1])) throw new ApiError("Impossible : des chambres utilisent cette catégorie.", 409); CAT_CH = CAT_CH.filter((c) => c.id !== +m[1]); return null; }],
  ["GET", /^\/admin-api\/chambres\/$/, 300, () => CHAMBRES.map(outCh)],
  ["POST", /^\/admin-api\/chambres\/$/, 400, (m, { body }) => { const r = { id: nid.ch++, ...checkChambre(body), disponible: true }; CHAMBRES.push(r); return outCh(r); }],
  ["PATCH", /^\/admin-api\/chambres\/(\d+)\/$/, 350, (m, { body }) => { const r = CHAMBRES.find((x) => x.id === +m[1]); if (!r) throw new ApiError("Chambre introuvable.", 404); Object.assign(r, checkChambre(body, r.id), { disponible: body.disponible !== false }); return outCh(r); }],
  ["GET", /^\/admin-api\/categories-produits\/$/, 250, () => CAT_PR.map(outCP)],
  ["POST", /^\/admin-api\/categories-produits\/$/, 400, (m, { body }) => { const n = nom(body); dup(CAT_PR, n); const c = { id: nid.cp++, nom: n }; CAT_PR.push(c); return outCP(c); }],
  ["PATCH", /^\/admin-api\/categories-produits\/(\d+)\/$/, 350, (m, { body }) => { const c = CAT_PR.find((x) => x.id === +m[1]); if (!c) throw new ApiError("Catégorie introuvable.", 404); const n = nom(body); dup(CAT_PR, n, c.id); c.nom = n; return outCP(c); }],
  ["DELETE", /^\/admin-api\/categories-produits\/(\d+)\/$/, 300, (m) => { if (PRODUITS_ADM.some((p) => p.categorie === +m[1])) throw new ApiError("Impossible : des produits utilisent cette catégorie.", 409); CAT_PR = CAT_PR.filter((c) => c.id !== +m[1]); return null; }],
  ["GET", /^\/admin-api\/produits\/$/, 300, () => PRODUITS_ADM.map(outPr)],
  ["POST", /^\/admin-api\/produits\/$/, 400, (m, { body }) => { const p = { id: nid.pr++, ...checkProduit(body) }; PRODUITS_ADM.push(p); return outPr(p); }],
  ["PATCH", /^\/admin-api\/produits\/(\d+)\/$/, 350, (m, { body }) => { const p = PRODUITS_ADM.find((x) => x.id === +m[1]); if (!p) throw new ApiError("Produit introuvable.", 404); Object.assign(p, checkProduit(body)); return outPr(p); }],
];

const ROUTES = [
  ["GET", /^\/espaces\/$/, 150, () => ESPACES],
  ["POST", /^\/auth\/rafraichir\/$/, 50, () => ({ access: "demo-access-token" })],
  ["POST", /^\/auth\/deconnexion\/$/, 50, () => null],
  ...CATALOGUE_ROUTES,
  ["POST", /^\/auth\/connexion-admin\/$/, 800, (m, { body }) => {
    if (!body.identifiant?.trim() || !body.mot_de_passe) throw new ApiError("Saisissez votre identifiant et votre mot de passe.", 400);
    const u = USERS.find((x) => x.identifiant === body.identifiant.trim() && x.role === "admin");
    if (!u) throw new ApiError("Identifiant ou mot de passe incorrect.", 401);   // démo : le mot de passe n’est pas vérifié
    return { access: "demo-access-token", utilisateur: { id: u.id, nom: u.nom, role: "admin" } };
  }],
  ["GET", /^\/admin-api\/utilisateurs\/$/, 350, (m, { params }) => {
    const q = (params.q || "").toLowerCase();
    return USERS.filter((u) => (u.nom + " " + u.identifiant).toLowerCase().includes(q));
  }],
  ["POST", /^\/admin-api\/utilisateurs\/$/, 500, (m, { body }) => {
    const d = checkUser(body); if (body.mot_de_passe === undefined) throw new ApiError("Le mot de passe initial est obligatoire.", 400);
    const u = { id: nextUser++, ...d, derniere_connexion_iso: null }; USERS.push(u); return u;
  }],
  ["PATCH", /^\/admin-api\/utilisateurs\/(\d+)\/$/, 450, (m, { body }) => {
    const u = USERS.find((x) => x.id === +m[1]); if (!u) throw new ApiError("Utilisateur introuvable.", 404);
    const d = checkUser(body, u.id);
    if (u.role === "admin" && (!d.actif || d.role !== "admin") && USERS.filter((x) => x.role === "admin" && x.actif).length < 2) throw new ApiError("Il doit rester au moins un administrateur actif.", 409);
    Object.assign(u, d); if (!u.actif) SESSIONS = SESSIONS.filter((s) => s.utilisateur.id !== u.id); return u;
  }],
  ["GET", /^\/admin-api\/sessions\/$/, 300, () => SESSIONS],
  ["POST", /^\/admin-api\/sessions\/(\d+)\/revoquer\/$/, 300, (m) => {
    if (!SESSIONS.some((s) => s.id === +m[1])) throw new ApiError("Session introuvable.", 404);
    SESSIONS = SESSIONS.filter((s) => s.id !== +m[1]); return null;
  }],
];

export async function demoAdminRequest(method, path, opts = {}) {
  for (const [meth, re, ms, fn] of ROUTES) {
    const m = meth === method && path.match(re);
    if (!m) continue;
    if (!reduced) await wait(ms);
    return JSON.parse(JSON.stringify(fn(m, { params: opts.params || {}, body: opts.body || {} }) ?? null));   // copie : comme une vraie réponse JSON
  }
  throw new ApiError("Route inconnue : " + method + " " + path, 404);
}
