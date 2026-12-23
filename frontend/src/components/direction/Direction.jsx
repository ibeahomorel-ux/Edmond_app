import { useState } from "react";
import { IcLogout } from "../../icons";
import ErrorState from "../ErrorState";
import { useDirection } from "./useDirection";
import { daysAgoIso, todayIso, validerFiltres } from "./meta";
import DirectionFilters from "./DirectionFilters";
import DirectionKpis from "./DirectionKpis";
import RevenueChart from "./RevenueChart";
import SpaceStats from "./SpaceStats";
import StockTable from "./StockTable";
import OccupancyDonut from "./OccupancyDonut";
import DirectionSkeleton from "./DirectionSkeleton";

/* Page Direction (lecture seule) : statistiques globales de l'hôtel, filtrables par espace et par période.
   N'affiche ni facture individuelle ni mouvement de stock : seulement des totaux issus des factures payées. */
export default function Direction({ user, onLogout }) {
  const [filtres, setFiltres] = useState({ espace: "tous", periode: "semaine", du: daysAgoIso(13), au: todayIso() });
  const { data, error, invalid, loading, refreshing, reload } = useDirection(filtres);
  const erreur = validerFiltres(filtres);
  const espaces = data?.parEspace ?? [{ slug: "reception", nom: "Réception" }, { slug: "lounge-bar", nom: "Lounge-Bar" }, { slug: "terrasse", nom: "Terrasse" }];

  return (
    <div className="ep-dir">
      <header className="dr-top">
        <span className="dr-brand">Espace<em>Pro</em></span><span className="dr-tag">Direction</span>
        <span className="dr-who">{user?.nom || "Directeur"}</span>
        <button type="button" className="dr-btn" onClick={onLogout}><IcLogout aria-hidden="true" />Déconnexion</button>
      </header>
      <main className="dr-main">
        <div className="dr-head"><h1>Tableau de bord de la direction</h1><p>Vue d’ensemble de l’activité de l’hôtel : chiffre d’affaires, statistiques par espace, stocks et occupation des chambres.</p></div>
        <DirectionFilters filtres={filtres} onChange={setFiltres} espaces={espaces} libelle={data?.periode.libelle} erreur={erreur} />

        {error && !data ? <ErrorState message={error} onRetry={reload} />
          : loading || (!data && !invalid) ? <DirectionSkeleton />
          : data && (
            <div className={"dr-body" + (refreshing || invalid ? " refreshing" : "")} aria-live="polite">
              <DirectionKpis d={data} />
              <RevenueChart d={data} />
              <SpaceStats d={data} onPick={(espace) => setFiltres((f) => ({ ...f, espace }))} />
              {(data.espace !== "reception" || data.occupation) && (
                <div className={data.espace !== "reception" && data.occupation ? "dr-two" : ""}>
                  {data.espace !== "reception" && <StockTable rows={data.stock} espaces={data.parEspace} />}
                  {data.occupation && <OccupancyDonut o={data.occupation} />}
                </div>
              )}
            </div>
          )}
        {error && data && <p className="dr-ferr" role="alert">{error}</p>}
        <p className="dr-note">Seules les factures payées sont comptabilisées. Cette page ne donne accès à aucune facture individuelle ni à aucun mouvement détaillé de stock.</p>
      </main>
    </div>
  );
}
