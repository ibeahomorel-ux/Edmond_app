/* =========================================================
   API DE L’APPLICATION — l’UNIQUE point d’accès aux données pour les composants.
   Chaque fonction : appelle une route du backend (voir API.md), puis convertit le JSON en modèle front (mappers.js).
   Mode : VITE_API_MODE = "http" (backend Django réel) ou "demo" (faux backend intégré, par défaut).
   ========================================================= */
import { request as httpRequest, setToken } from "./http";
import { demoRequest } from "./demo/demoServer";
import * as M from "./mappers";

export const MODE = import.meta.env?.VITE_API_MODE === "http" ? "http" : "demo";
const request = MODE === "http" ? httpRequest : demoRequest;
const esp = (slug) => `/espaces/${slug}`;

/* ---------- Données d’amorçage (avant connexion) ---------- */
export const etablissement = async () => M.toEtablissement(await request("GET", "/etablissement/"));
export const espaces = async () => (await request("GET", "/espaces/")).map(M.toEspace);

/* ---------- Authentification ---------- */
export async function connecter(slug, identifiant, motDePasse) {
  const r = await request("POST", "/auth/connexion/", { body: { espace: slug, identifiant, mot_de_passe: motDePasse } });
  setToken(r.access);   // jeton d’accès JWT (en mémoire). Le jeton de rafraîchissement arrive en cookie HttpOnly.
  return { id: r.utilisateur.id, nom: r.utilisateur.nom };
}
export async function deconnecter() { try { await request("POST", "/auth/deconnexion/"); } finally { setToken(null); } }

/* ---------- Catalogue : { total, pages, page, items:[{id,n,p,c}] } ---------- */
export async function catalogue(slug, { cat, q, page, taille }) {
  const j = await request("GET", `${esp(slug)}/produits/`, { params: { categorie: cat === "Tous" ? "" : cat, q, page, taille } });
  return M.toPage(j, M.toProduit, taille);
}

/* ---------- Factures ---------- */
export async function factures(slug, { q, filtre, page, taille = 10 }) {
  const j = await request("GET", `${esp(slug)}/factures/`, { params: { q, date: filtre, page, taille } });
  return M.toPage(j, M.toFacture, taille);
}
export const facture = async (slug, id) => M.toFacture(await request("GET", `${esp(slug)}/factures/${id}/`));
/** Crée la facture : le serveur attribue le numéro et la date et calcule le total. lignes = [{id, qty}] */
export async function creerFacture(slug, { nom, tel, lignes }) {
  const body = { client: { nom, telephone: tel }, lignes: lignes.map((l) => ({ produit: l.id, quantite: l.qty })) };
  const headers = { "Idempotency-Key": crypto.randomUUID() };   // un double clic ne crée jamais deux factures (le backend rejoue la même réponse)
  return M.toFacture(await request("POST", `${esp(slug)}/factures/`, { body, headers }));
}
export const annulerFacture = async (slug, id, raison) => M.toFacture(await request("POST", `${esp(slug)}/factures/${id}/annuler/`, { body: { raison } }));

/* ---------- Tableau de bord ---------- */
export const tableauDeBord = async (slug) => M.toTableauDeBord(await request("GET", `${esp(slug)}/tableau-de-bord/`));
export const evolution = async (slug, periode) => M.toEvolution(await request("GET", `${esp(slug)}/tableau-de-bord/evolution/`, { params: { periode } }));
