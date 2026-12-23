import { fmt, dmy, hm } from "../utils";
import { useHotel } from "../context";

/* Données d’un ticket de prévisualisation (facture non encore enregistrée en base) */
export function draftReceiptData({ rows, name, tel }, space, date = new Date()) {
  const room = !!space.rooms;
  return {
    no: "",
    preview: true,
    cli: room ? name : (name || "Client passage"),
    tel: room ? tel : "",
    space: space.label,
    room,
    date: dmy(date),
    time: hm(date),
    extra: [],
    lines: rows.map((l) => ({ n: l.n, q: l.qty, p: l.p })),
    void: null,
  };
}

/* Données d’un ticket à partir d’une facture (utilisé par l’impression ET par l’aperçu de l’Historique) */
export function receiptData(f, space, { detail = false } = {}) {
  const room = !!space.rooms, c = f.annulation;
  return {
    no: f.numero, cli: f.client || "Client passage", tel: room ? f.tel : "", space: space.label, room,
    date: dmy(f.date), time: hm(f.date),
    extra: detail ? [["Serveur", f.serveur], ...(room ? [] : [["Table", f.table]]), ["Statut", c ? "Annulée" : "Payée"], ...(c ? [] : [["Règlement", f.mode]])] : [],
    lines: f.lignes, void: c ? { reason: c.raison, when: c.date.toLocaleDateString("fr-FR") + " à " + hm(c.date) } : null,
  };
}

/* TICKET DE FACTURE (80 mm) : un seul modèle */
export default function Receipt({ d }) {
  const HOTEL = useHotel();
  const qt = d.lines.reduce((a, l) => a + l.q, 0), total = d.lines.reduce((a, l) => a + l.p * l.q, 0);
  const info = [["Client", d.cli], ...(d.tel ? [["Tél", d.tel]] : []), ["Espace", d.space], ["Date", d.date], ["Heure", d.time], ...(d.extra || []).filter(([, v]) => v && v !== "—")];
  return (
    <article className="inv-sheet">
      <header className="inv-head">
        <span className="brand-logo" role="img" aria-label="Logo Espace Pro"></span>
        <p className="inv-hotel">{HOTEL.nom.toUpperCase()}</p>
        <p>{HOTEL.slogan}</p>
        <p>{HOTEL.adresse}</p>
        {HOTEL.telephone && <p>Tél : {HOTEL.telephone}</p>}
      </header>
      <div className="inv-sep dbl"></div>
      <div className="inv-title"><h2>FACTURE</h2>{d.no && <p>{d.no}</p>}</div>
      {d.void && <div className="inv-void"><b>FACTURE ANNULÉE</b><span>Raison : {d.void.reason}</span><small>Le {d.void.when}</small></div>}
      <dl className="inv-info">{info.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <div className="inv-sep"></div>
      <section className="inv-items">
        <h3>{d.room ? "LISTE DES CHAMBRES" : "LISTE DES ARTICLES"}</h3>
        <ol>{d.lines.map((l, i) => <li key={i}><span className="n">{i + 1}- {l.n}</span><span className="q">{l.q} x {fmt(l.p)}</span><span className="t">= {fmt(l.p * l.q)} FCFA</span></li>)}</ol>
      </section>
      <div className="inv-sep"></div>
      <div className="inv-sum">
        <div className="inv-sum-total"><span>MONTANT TOTAL</span><b className={d.void ? "void" : undefined}>{fmt(total)} FCFA</b></div>
        <div className="inv-sum-qty"><span>{d.room ? "Nuits totales" : "Qté totale"}</span><b>{qt} {d.room ? "nuit" : "article"}{qt > 1 ? "s" : ""}</b></div>
      </div>
      <div className="inv-sep dbl"></div>
      <footer className="inv-foot"><p>MERCI DE VOTRE CONFIANCE</p><p>ET À BIENTÔT !</p></footer>
    </article>
  );
}
