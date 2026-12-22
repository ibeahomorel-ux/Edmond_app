import { NAV_ICONS, IcPrev, IcUser, IcCalendar, IcClock } from "../icons";
import { useEffect, useState } from "react";
import { useHotel } from "../context";

const NAV = [["fact", "Facturation"], ["dash", "Tableau de bord"], ["hist", "Historique"]];

/* Barre latérale rétractable (état mémorisé) */
export function Sidebar({ view, onView, onLogout, collapsed, onToggle, canDashboard = true }) {
  const t = collapsed ? "Agrandir le menu" : "Réduire le menu";
  const items = canDashboard ? NAV : NAV.filter(([k]) => k !== "dash");
  return (
    <nav className="sidebar" id="sidebar" aria-label="Navigation principale">
      <div className="side-head">
        <div className="brand">
          <span className="brand-logo" role="img" aria-label="Logo Espace Pro"></span>
          <b className="brand-short">EP</b><span className="brand-full">Espace<em>Pro</em></span></div>
        <button className="side-toggle" id="side-toggle" type="button" aria-controls="sidebar" aria-expanded={!collapsed} aria-label={t} title={t} onClick={onToggle}><IcPrev aria-hidden="true" /></button>
      </div>
      {items.map(([k, label]) => { const Ico = NAV_ICONS[k]; return (
        <button key={k} className={"nav-item" + (view === k ? " active" : "")} data-view={k} title={label} onClick={() => onView(k)}><span className="nav-ico" aria-hidden="true"><Ico /></span><span className="nav-label">{label}</span></button>
      ); })}
      <button className="nav-item" id="logout" title="Déconnexion" onClick={onLogout}><span className="nav-ico" aria-hidden="true"><NAV_ICONS.logout /></span><span className="nav-label">Déconnexion</span></button>
    </nav>
  );
}

/* Barre du haut : espace actif, date et heure en direct */
export function Topbar({ space }) {
  const HOTEL = useHotel();
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(i); }, []);
  return (
    <header className="topbar">
      <div className="avatar"><IcUser color="#fff" aria-hidden="true" /></div>
      <div className="client"><b>Client : {HOTEL.nom}</b><small id="client-sub">{space.label} • {HOTEL.ville}</small></div>
      <div className="status">En ligne</div>
      <div className="spacer"></div>
      <div className="chip"><IcCalendar aria-hidden="true" /><span id="date">{now.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}</span></div>
      <div className="chip"><IcClock aria-hidden="true" /><span id="clock">{now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span></div>
    </header>
  );
}
