import { request as httpRequest, setToken } from "./http";
import { demoRequest } from "./demo/demoServer";
import * as M from "./mappers";

export const MODE = import.meta.env?.VITE_API_MODE === "http" ? "http" : "demo";
const request = MODE === "http" ? httpRequest : demoRequest;
const espace = (slug) => `/espaces/${slug}`;

export const etablissement = async () => M.toEtablissement(await request("GET", "/etablissement/"));
export const espaces = async () => (await request("GET", "/espaces/")).map(M.toEspace);

export async function connecter(slug, identifiant, motDePasse) {
  const session = await request("POST", "/auth/connexion/", { body: { espace: slug, identifiant, mot_de_passe: motDePasse } });
  if (MODE === "http") setToken(session.access);
  return { id: session.utilisateur.id, nom: session.utilisateur.nom, role: session.utilisateur.role };
}
export async function deconnecter() { try { await request("POST", "/auth/deconnexion/"); } finally { setToken(null); } }

export async function catalogue(slug, { cat, q, page, taille }) {
  const json = await request("GET", `${espace(slug)}/produits/`, { params: { categorie: cat === "Tous" ? "" : cat, q, page, taille } });
  return M.toPage(json, M.toProduit, taille);
}
export async function factures(slug, { q, filtre, page, taille = 10 }) {
  const json = await request("GET", `${espace(slug)}/factures/`, { params: { q, date: filtre, page, taille } });
  return M.toPage(json, M.toFacture, taille);
}
export const facture = async (slug, id) => M.toFacture(await request("GET", `${espace(slug)}/factures/${id}/`));
export async function creerFacture(slug, { nom, tel, lignes }) {
  const body = { client: { nom, telephone: tel }, lignes: lignes.map((ligne) => ({ produit: ligne.id, quantite: ligne.qty })) };
  return M.toFacture(await request("POST", `${espace(slug)}/factures/`, { body, headers: { "Idempotency-Key": crypto.randomUUID() } }));
}
export const annulerFacture = async (slug, id, raison) => M.toFacture(await request("POST", `${espace(slug)}/factures/${id}/annuler/`, { body: { raison } }));
export const tableauDeBord = async (slug) => M.toTableauDeBord(await request("GET", `${espace(slug)}/tableau-de-bord/`));
export const evolution = async (slug, periode) => M.toEvolution(await request("GET", `${espace(slug)}/tableau-de-bord/evolution/`, { params: { periode } }));

export async function connecterAdmin(identifiant, motDePasse) {
  const session = await httpRequest("POST", "/auth/connexion-admin/", { body: { identifiant, mot_de_passe: motDePasse } });
  setToken(session.access);
  return session.utilisateur;
}
export const utilisateurs = async ({ q } = {}) => httpRequest("GET", "/admin-api/utilisateurs/", { params: { q } });
const corpsUtilisateur = (utilisateur) => ({ nom: utilisateur.nom, identifiant: utilisateur.identifiant, role: utilisateur.role, espaces: utilisateur.espaces, actif: utilisateur.actif, ...(utilisateur.mdp ? { mot_de_passe: utilisateur.mdp } : {}) });
export const creerUtilisateur = (utilisateur) => httpRequest("POST", "/admin-api/utilisateurs/", { body: corpsUtilisateur(utilisateur) });
export const modifierUtilisateur = (id, utilisateur) => httpRequest("PATCH", `/admin-api/utilisateurs/${id}/`, { body: corpsUtilisateur(utilisateur) });
export const sessionsOuvertes = async () => {
  const sessions = await httpRequest("GET", "/admin-api/sessions/");
  return sessions.map((item) => ({ id: item.id, nom: item.utilisateur.nom, role: item.utilisateur.role, espace: item.espace, debut: new Date(item.debut_iso), activite: new Date(item.derniere_activite_iso) }));
};
export const revoquerSession = (id) => httpRequest("POST", `/admin-api/sessions/${id}/revoquer/`);
