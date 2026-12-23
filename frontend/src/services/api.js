import { request as httpRequest, ensureCsrf } from "./http";
import { demoRequest } from "./demo/demoServer";
import * as M from "./mappers";

export const MODE = import.meta.env?.VITE_API_MODE === "http" ? "http" : "demo";
const request = MODE === "http" ? httpRequest : demoRequest;
const espace = (slug) => `/espaces/${slug}`;

export { ensureCsrf };

export const etablissement = async () => M.toEtablissement(await request("GET", "/etablissement/"));
export const espaces = async () => (await request("GET", "/espaces/")).map(M.toEspace);

export async function connecter(slug, identifiant, motDePasse) {
  const session = await request("POST", "/auth/connexion/", {
    body: { espace: slug, identifiant, mot_de_passe: motDePasse },
  });
  return {
    id: session.utilisateur.id,
    nom: session.utilisateur.nom,
    role: session.utilisateur.role,
    peutAnnuler: !!session.utilisateur.peut_annuler_factures,
  };
}

export async function deconnecter() {
  await request("POST", "/auth/deconnexion/");
}

export async function sessionActive() {
  const session = await request("GET", "/auth/session/");
  if (!session?.utilisateur) return null;
  return {
    utilisateur: {
      id: session.utilisateur.id,
      nom: session.utilisateur.nom,
      role: session.utilisateur.role,
      peutAnnuler: !!session.utilisateur.peut_annuler_factures,
    },
    espace: session.espace || null,
  };
}

export async function catalogue(slug, { cat, q, page, taille }) {
  const json = await request("GET", `${espace(slug)}/produits/`, {
    params: { categorie: cat === "Tous" ? "" : cat, q, page, taille },
  });
  return M.toPage(json, M.toProduit, taille);
}

export async function factures(slug, { q, filtre, page, taille = 10 }) {
  const json = await request("GET", `${espace(slug)}/factures/`, {
    params: { q, date: filtre, page, taille },
  });
  return M.toPage(json, M.toFacture, taille);
}

export const facture = async (slug, id) =>
  M.toFacture(await request("GET", `${espace(slug)}/factures/${id}/`));

export async function creerFacture(slug, { nom, tel, lignes }, idempotencyKey = crypto.randomUUID()) {
  const body = {
    client: { nom, telephone: tel },
    lignes: lignes.map((ligne) => ({ produit: ligne.id, quantite: ligne.qty })),
  };
  return M.toFacture(
    await request("POST", `${espace(slug)}/factures/`, {
      body,
      headers: { "Idempotency-Key": idempotencyKey },
    })
  );
}

export const annulerFacture = async (slug, id, raison) =>
  M.toFacture(await request("POST", `${espace(slug)}/factures/${id}/annuler/`, { body: { raison } }));

export const tableauDeBord = async (slug) =>
  M.toTableauDeBord(await request("GET", `${espace(slug)}/tableau-de-bord/`));

export const evolution = async (slug, periode) =>
  M.toEvolution(
    await request("GET", `${espace(slug)}/tableau-de-bord/evolution/`, { params: { periode } })
  );

// Ré-export unifié des services admin pour compatibilité.
export {
  connecterAdmin,
  sessionCourante,
  utilisateurs,
  creerUtilisateur,
  modifierUtilisateur,
  sessionsOuvertes,
  revoquerSession,
} from "./admin/api";
