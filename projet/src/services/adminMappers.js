/* Admin : JSON du backend (clés en français, snake_case) → modèle utilisé par les composants. */
const date = (iso) => (iso ? new Date(iso) : null);
const n = (v) => (v == null ? 0 : Number(v));   // Django REST renvoie parfois les décimaux en chaîne : "25000.00"

/** Espace de travail (route publique GET /espaces/) : seuls le slug et le nom servent à l'administration */
export const toEspace = (j) => ({ slug: j.slug, label: j.nom });

/* ---------- Utilisateurs et sessions ---------- */
export const ROLES = { receptionniste: "Réceptionniste", commercial: "Commercial", directeur: "Directeur", admin: "Administrateur" };

/** Utilisateur : { id, nom, identifiant, role, espaces:[slug], peut_annuler_factures, actif, derniere_connexion_iso } */
export const toUtilisateur = (j) => ({
  id: j.id, nom: j.nom, identifiant: j.identifiant, role: j.role, espaces: j.espaces || [], annulation: !!j.peut_annuler_factures,
  actif: j.actif !== false, derniere: date(j.derniere_connexion_iso),
});
/** Session ouverte : { id, utilisateur:{id,nom,role}, espace: slug|null, debut_iso, derniere_activite_iso } */
export const toSession = (j) => ({ id: j.id, nom: j.utilisateur.nom, role: j.utilisateur.role, espace: j.espace || null, debut: date(j.debut_iso), activite: date(j.derniere_activite_iso) });

/* ---------- Administration : chambres et produits ---------- */
/** { id, nom, prix_nuit, nb_chambres } */
export const toCatChambre = (j) => ({ id: j.id, nom: j.nom, prix: n(j.prix_nuit), nb: n(j.nb_chambres) });
/** { id, numero, categorie:{id,nom}, prix_nuit (calculé par le serveur depuis la catégorie), disponible } */
export const toChambre = (j) => ({ id: j.id, num: j.numero, cat: j.categorie.id, catNom: j.categorie.nom, prix: n(j.prix_nuit), dispo: j.disponible !== false });
/** { id, nom, nb_produits } */
export const toCatProduit = (j) => ({ id: j.id, nom: j.nom, nb: n(j.nb_produits) });
/** { id, nom, categorie:{id,nom}, prix, espaces:[slug], actif } */
export const toProduitAdmin = (j) => ({ id: j.id, nom: j.nom, cat: j.categorie.id, catNom: j.categorie.nom, prix: n(j.prix), espaces: j.espaces || [], actif: j.actif !== false });
