/* =========================================================
   API ADMINISTRATION — l'unique point d'accès aux données pour les composants de components/admin/.
   Contrat des routes : API.md, section « Administration ». Réservé au rôle « admin » côté serveur.
   ========================================================= */
import { request as httpRequest, setToken } from "./http";
import { demoAdminRequest } from "./demo/demoAdmin";
import * as M from "./adminMappers";

export const MODE = import.meta.env?.VITE_API_MODE === "http" ? "http" : "demo";
const request = MODE === "http" ? httpRequest : demoAdminRequest;

/* ---------- Données publiques et session ---------- */
export const espaces = async () => (await request("GET", "/espaces/")).map(M.toEspace);
export async function deconnecter() { try { await request("POST", "/auth/deconnexion/"); } finally { setToken(null); } }

export async function connecterAdmin(identifiant, motDePasse) {
  const r = await request("POST", "/auth/connexion-admin/", { body: { identifiant, mot_de_passe: motDePasse } });
  setToken(r.access);
  return { id: r.utilisateur.id, nom: r.utilisateur.nom };
}
export const utilisateurs = async ({ q } = {}) => (await request("GET", "/admin-api/utilisateurs/", { params: { q } })).map(M.toUtilisateur);
const corpsUtilisateur = (u) => ({ nom: u.nom, identifiant: u.identifiant, role: u.role, espaces: u.espaces, peut_annuler_factures: u.annulation, actif: u.actif, ...(u.mdp ? { mot_de_passe: u.mdp } : {}) });
export const creerUtilisateur = async (u) => M.toUtilisateur(await request("POST", "/admin-api/utilisateurs/", { body: corpsUtilisateur(u) }));
export const modifierUtilisateur = async (id, u) => M.toUtilisateur(await request("PATCH", `/admin-api/utilisateurs/${id}/`, { body: corpsUtilisateur(u) }));
export const sessionsOuvertes = async () => (await request("GET", "/admin-api/sessions/")).map(M.toSession);
export const revoquerSession = (id) => request("POST", `/admin-api/sessions/${id}/revoquer/`);

/* ---------- Administration : chambres (catégories + chambres) ---------- */
export const categoriesChambres = async () => (await request("GET", "/admin-api/categories-chambres/")).map(M.toCatChambre);
export const creerCatChambre = async (c) => M.toCatChambre(await request("POST", "/admin-api/categories-chambres/", { body: { nom: c.nom, prix_nuit: c.prix } }));
export const modifierCatChambre = async (id, c) => M.toCatChambre(await request("PATCH", `/admin-api/categories-chambres/${id}/`, { body: { nom: c.nom, prix_nuit: c.prix } }));
export const supprimerCatChambre = (id) => request("DELETE", `/admin-api/categories-chambres/${id}/`);
export const chambres = async () => (await request("GET", "/admin-api/chambres/")).map(M.toChambre);   // le prix vient de la catégorie (jamais saisi)
export const creerChambre = async (c) => M.toChambre(await request("POST", "/admin-api/chambres/", { body: { numero: c.num, categorie: c.cat } }));
export const modifierChambre = async (id, c) => M.toChambre(await request("PATCH", `/admin-api/chambres/${id}/`, { body: { numero: c.num, categorie: c.cat, disponible: c.dispo } }));

/* ---------- Administration : produits (catégories + produits) ---------- */
export const categoriesProduits = async () => (await request("GET", "/admin-api/categories-produits/")).map(M.toCatProduit);
export const creerCatProduit = async (c) => M.toCatProduit(await request("POST", "/admin-api/categories-produits/", { body: { nom: c.nom } }));
export const modifierCatProduit = async (id, c) => M.toCatProduit(await request("PATCH", `/admin-api/categories-produits/${id}/`, { body: { nom: c.nom } }));
export const supprimerCatProduit = (id) => request("DELETE", `/admin-api/categories-produits/${id}/`);
export const produitsAdmin = async () => (await request("GET", "/admin-api/produits/")).map(M.toProduitAdmin);
const corpsProduit = (p) => ({ nom: p.nom, categorie: p.cat, prix: p.prix, espaces: p.espaces, actif: p.actif });
export const creerProduit = async (p) => M.toProduitAdmin(await request("POST", "/admin-api/produits/", { body: corpsProduit({ actif: true, ...p }) }));
export const modifierProduit = async (id, p) => M.toProduitAdmin(await request("PATCH", `/admin-api/produits/${id}/`, { body: corpsProduit(p) }));
