/* Admin : JSON du backend (clés en français, snake_case) → modèle utilisé par les composants. */
const date = (iso) => (iso ? new Date(iso) : null);
const n = (v) => (v == null ? 0 : Number(v));

/** Espace de travail (route publique GET /espaces/) */
export const toEspace = (j) => ({ slug: j.slug, label: j.nom, type: j.type || "produits" });

/* ---------- Utilisateurs et sessions (aligné sur le backend Django) ---------- */
export const ROLES = {
  caissier: "Caissier",
  gerant: "Gérant",
  directeur: "Directeur",
  admin: "Administrateur",
};

export const toUtilisateur = (j) => ({
  id: j.id,
  nom: j.nom,
  identifiant: j.identifiant,
  role: j.role,
  espaces: j.espaces || [],
  annulation: !!j.peut_annuler_factures,
  actif: j.actif !== false,
  derniere: date(j.derniere_connexion_iso),
});

export const toSession = (j) => ({
  id: j.id,
  nom: j.utilisateur.nom,
  role: j.utilisateur.role,
  espace: j.espace || null,
  debut: date(j.debut_iso),
  activite: date(j.derniere_activite_iso),
});

/* ---------- Administration : chambres et produits ---------- */
export const toCatChambre = (j) => ({
  id: j.id,
  nom: j.nom,
  prix: n(j.prix_nuit),
  nb: n(j.nb_chambres),
});

export const toChambre = (j) => ({
  id: j.id,
  num: j.numero,
  cat: j.categorie.id,
  catNom: j.categorie.nom,
  prix: n(j.prix_nuit),
  dispo: j.disponible !== false,
});

export const toCatProduit = (j) => ({
  id: j.id,
  nom: j.nom,
  nb: n(j.nb_produits),
});

export const toProduitAdmin = (j) => ({
  id: j.id,
  nom: j.nom,
  cat: j.categorie.id,
  catNom: j.categorie.nom,
  prix: n(j.prix),
  espaces: j.espaces || [],
  actif: j.actif !== false,
});
