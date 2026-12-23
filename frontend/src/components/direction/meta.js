/* Direction : couleur et icône de chaque espace (le backend renvoie le slug et le nom ; l'apparence reste côté interface). */
import { IcReception, IcLounge, IcTerrasse } from "../../icons";

export const ESPACE_META = {
  reception: { col: "var(--dr-c1)", Icon: IcReception, unite: "séjours" },
  "lounge-bar": { col: "var(--dr-c2)", Icon: IcLounge, unite: "factures" },
  terrasse: { col: "var(--dr-c3)", Icon: IcTerrasse, unite: "factures" },
};
export const metaOf = (slug) => ESPACE_META[slug] || { col: "var(--dr-c3)", Icon: IcReception, unite: "factures" };

export const PERIODES = [["jour", "Journée"], ["semaine", "Semaine"], ["mois", "Mois"], ["personnalisee", "Personnalisée"]];

/* Dates AAAA-MM-JJ en heure locale (jamais toISOString : décalage UTC) */
export const isoDate = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const todayIso = () => isoDate(new Date());
export const daysAgoIso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d); };

/* Contrôle de la période personnalisée (le serveur refait les mêmes contrôles) */
export function validerFiltres({ periode, du, au }) {
  if (periode !== "personnalisee") return "";
  if (!du || !au) return "Choisissez une date de début et une date de fin.";
  if (du > au) return "La date de début doit précéder la date de fin.";
  if (au > todayIso()) return "La date de fin ne peut pas être dans le futur.";
  if ((new Date(au) - new Date(du)) / 864e5 > 365) return "La période ne peut pas dépasser un an.";
  return "";
}
