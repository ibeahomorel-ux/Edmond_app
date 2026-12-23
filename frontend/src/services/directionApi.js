/* =========================================================
   API DIRECTION — l'unique point d'accès aux données pour les composants de components/direction/.
   Contrat de la route : API.md, section « Direction ». Réservé au rôle « directeur » côté serveur (403 sinon).
   ========================================================= */
import { request as httpRequest } from "./http";
import { demoRequest } from "./demo/demoServer";
import * as M from "./directionMappers";

export { deconnecter, MODE } from "./api";
const request = (import.meta.env?.VITE_API_MODE === "http") ? httpRequest : demoRequest;

/** Statistiques globales. filtres = { espace:"tous"|slug, periode:"jour"|"semaine"|"mois"|"personnalisee", du, au } (du/au : AAAA-MM-JJ, période personnalisée seulement) */
export async function tableauDeBord({ espace, periode, du, au }) {
  const custom = periode === "personnalisee";
  const j = await request("GET", "/direction/tableau-de-bord/", { params: { espace, periode, du: custom ? du : "", au: custom ? au : "" } });
  return M.toTableauDeBord(j);
}
