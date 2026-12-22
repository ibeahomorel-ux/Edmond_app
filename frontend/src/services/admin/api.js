/* =========================================================
   API DU MODULE ADMINISTRATION — unique point d'accès aux données des composants admin.
   Authentification par session Django (cookie HttpOnly + en-tête X-CSRFToken).
   ========================================================= */
import { request } from "./transport";
import * as M from "./mappers";

/* ---------- Données publiques et session ---------- */
export const espaces = async () => (await request("GET", "/espaces/")).map(M.toEspace);
export const deconnecter = () => request("POST", "/auth/deconnexion/");

export async function sessionCourante() {
  const r = await request("GET", "/auth/session/");
  if (!r?.utilisateur || r.utilisateur.role !== "admin") return null;
  return { id: r.utilisateur.id, nom: r.utilisateur.nom, role: r.utilisateur.role };
}

export async function connecterAdmin(identifiant, motDePasse) {
  const r = await request("POST", "/auth/connexion-admin/", {
    body: { identifiant, mot_de_passe: motDePasse },
  });
  return { id: r.utilisateur.id, nom: r.utilisateur.nom, role: r.utilisateur.role };
}

/* ---------- Administration : utilisateurs et sessions ---------- */
export const utilisateurs = async ({ q } = {}) =>
  (await request("GET", "/admin-api/utilisateurs/", { params: { q } })).map(M.toUtilisateur);

const corpsUtilisateur = (u) => {
  const body = {};
  if (u.nom !== undefined) body.nom = u.nom;
  if (u.identifiant !== undefined) body.identifiant = u.identifiant;
  if (u.role !== undefined) body.role = u.role;
  if (u.espaces !== undefined) body.espaces = u.espaces;
  if (u.annulation !== undefined) body.peut_annuler_factures = !!u.annulation;
  if (u.actif !== undefined) body.actif = !!u.actif;
  if (u.mdp) body.mot_de_passe = u.mdp;
  return body;
};

export const creerUtilisateur = async (u) =>
  M.toUtilisateur(await request("POST", "/admin-api/utilisateurs/", { body: corpsUtilisateur(u) }));

export const modifierUtilisateur = async (id, u) =>
  M.toUtilisateur(
    await request("PATCH", `/admin-api/utilisateurs/${id}/`, { body: corpsUtilisateur(u) })
  );

export const sessionsOuvertes = async () =>
  (await request("GET", "/admin-api/sessions/")).map(M.toSession);

export const revoquerSession = (id) =>
  request("POST", `/admin-api/sessions/${id}/revoquer/`);

/* ---------- Administration : chambres (catégories + chambres) ---------- */
export const categoriesChambres = async () =>
  (await request("GET", "/admin-api/categories-chambres/")).map(M.toCatChambre);

export const creerCatChambre = async (c) =>
  M.toCatChambre(
    await request("POST", "/admin-api/categories-chambres/", {
      body: { nom: c.nom, prix_nuit: c.prix },
    })
  );

export const modifierCatChambre = async (id, c) =>
  M.toCatChambre(
    await request("PATCH", `/admin-api/categories-chambres/${id}/`, {
      body: {
        ...(c.nom !== undefined ? { nom: c.nom } : {}),
        ...(c.prix !== undefined ? { prix_nuit: c.prix } : {}),
      },
    })
  );

export const supprimerCatChambre = (id) =>
  request("DELETE", `/admin-api/categories-chambres/${id}/`);

export const chambres = async () =>
  (await request("GET", "/admin-api/chambres/")).map(M.toChambre);

export const creerChambre = async (c) =>
  M.toChambre(
    await request("POST", "/admin-api/chambres/", {
      body: { numero: c.num, categorie: c.cat },
    })
  );

export const modifierChambre = async (id, c) =>
  M.toChambre(
    await request("PATCH", `/admin-api/chambres/${id}/`, {
      body: {
        ...(c.num !== undefined ? { numero: c.num } : {}),
        ...(c.cat !== undefined ? { categorie: c.cat } : {}),
        ...(c.dispo !== undefined ? { disponible: !!c.dispo } : {}),
      },
    })
  );

/* ---------- Administration : produits (catégories + produits) ---------- */
export const categoriesProduits = async () =>
  (await request("GET", "/admin-api/categories-produits/")).map(M.toCatProduit);

export const creerCatProduit = async (c) =>
  M.toCatProduit(await request("POST", "/admin-api/categories-produits/", { body: { nom: c.nom } }));

export const modifierCatProduit = async (id, c) =>
  M.toCatProduit(
    await request("PATCH", `/admin-api/categories-produits/${id}/`, { body: { nom: c.nom } })
  );

export const supprimerCatProduit = (id) =>
  request("DELETE", `/admin-api/categories-produits/${id}/`);

export const produitsAdmin = async () =>
  (await request("GET", "/admin-api/produits/")).map(M.toProduitAdmin);

const corpsProduit = (p) => {
  const body = {};
  if (p.nom !== undefined) body.nom = p.nom;
  if (p.cat !== undefined) body.categorie = p.cat;
  if (p.prix !== undefined) body.prix = p.prix;
  if (p.espaces !== undefined) body.espaces = p.espaces;
  if (p.actif !== undefined) body.actif = !!p.actif;
  return body;
};

export const creerProduit = async (p) =>
  M.toProduitAdmin(
    await request("POST", "/admin-api/produits/", { body: corpsProduit({ actif: true, ...p }) })
  );

export const modifierProduit = async (id, p) =>
  M.toProduitAdmin(await request("PATCH", `/admin-api/produits/${id}/`, { body: corpsProduit(p) }));
