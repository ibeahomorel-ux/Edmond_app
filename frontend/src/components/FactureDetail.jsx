import { fmt, dmy, hm } from "../utils";

/* Détail d’une facture (Historique) : uniquement les informations de la facture et sa commande, sans le modèle de ticket */
export default function FactureDetail({ f, space }) {
  const room = !!space.rooms, c = f.annulation;
  const qt = f.lignes.reduce((a, l) => a + l.q, 0);
  const info = [
    ["Client", room ? f.client : "Client passage"], ...(room && f.tel ? [["Téléphone", f.tel]] : []),
    ["Espace", space.label], ["Date", dmy(f.date)], ["Heure", hm(f.date)],
    ...(f.serveur && f.serveur !== "—" ? [["Serveur", f.serveur]] : []),
    ...(!room && f.table && f.table !== "—" ? [["Table", f.table]] : []),
    ...(!c && f.mode && f.mode !== "—" ? [["Règlement", f.mode]] : []),
  ];
  return (
    <div className="fd">
      <div className="fd-head">
        <div><small>Facture</small><h2>#{f.numero}</h2></div>
        {c ? <span className="h-no">Annulée</span> : <span className="h-ok">Payée</span>}
      </div>
      {c && <div className="fd-void"><b>Facture annulée</b><span>Raison : {c.raison}</span><small>Le {c.date.toLocaleDateString("fr-FR")} à {hm(c.date)}</small></div>}
      <dl className="fd-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h3>{room ? "Chambres réservées" : "Commande"}</h3>
      <table className="fd-lines">
        <thead><tr><th>{room ? "Chambre" : "Article"}</th><th>{room ? "Nuits" : "Qté"}</th><th>Prix</th><th>Total</th></tr></thead>
        <tbody>{f.lignes.map((l, i) => <tr key={i}><td>{l.n}</td><td>{l.q}</td><td>{fmt(l.p)}</td><td>{fmt(l.p * l.q)}</td></tr>)}</tbody>
      </table>
      <div className="fd-total"><span>{qt} {room ? "nuit" : "article"}{qt > 1 ? "s" : ""}</span><span>Total <b className={c ? "void" : undefined}>{fmt(f.total)} FCFA</b></span></div>
    </div>
  );
}
