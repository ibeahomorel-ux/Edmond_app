import { IcSearch, IcPrev, IcNext } from "../icons";
import { useEffect, useRef, useState } from "react";
import { factures, facture, annulerFacture } from "../services/api";
import ErrorState from "./ErrorState";
import { fmt, hm, sameDay, REDUCED } from "../utils";
import FactureDetail from "./FactureDetail";
import CancelDialog from "./CancelDialog";

const NOW = new Date();
const day = (d) => sameDay(d, NOW) ? "Aujourd’hui" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const SkRows = () => Array.from({ length: 8 }, (_, i) => <li className="h-row sk-row" aria-hidden="true" key={i}><i className="sk"></i><i className="sk"></i><i className="sk" style={{ width: "70%", marginLeft: "auto" }}></i><i className="sk"></i></li>);
const SkDetail = () => <div className="sk-detail" aria-hidden="true"><i className="sk" style={{ height: 38, width: "55%", marginBottom: 18 }}></i><i className="sk" style={{ width: "80%" }}></i><i className="sk" style={{ width: "65%" }}></i><i className="sk" style={{ width: "72%", marginBottom: 22 }}></i>{[0, 1, 2, 3].map((i) => <i key={i} className="sk" style={{ height: 18 }}></i>)}<i className="sk" style={{ height: 60, marginTop: 20 }}></i></div>;

/* Vue Historique : liste des factures + ticket de la facture sélectionnée + annulation */
export default function Historique({ space, active, canCancel = true }) {
  const c = space;
  const [q, setQ] = useState(""), [flt, setFlt] = useState("all"), [page, setPage] = useState(1), [sel, setSel] = useState(0);
  const [list, setList] = useState(null), [loading, setLoading] = useState(true), [anim, setAnim] = useState(true);
  const [detail, setDetail] = useState(undefined), [dLoading, setDLoading] = useState(true);
  const [tick, setTick] = useState(0), [dlg, setDlg] = useState(false);
  const [err, setErr] = useState(""), silent = useRef(false), selRef = useRef(0), dSeq = useRef(0);
  selRef.current = sel;

  const loadDetail = (id, skeleton = true) => {
    const my = ++dSeq.current;
    if (skeleton && !REDUCED) setDLoading(true);
    facture(c.slug, id).then((f) => { if (my === dSeq.current) { setDetail(f); setDLoading(false); } })
      .catch((e) => { if (my === dSeq.current) { setDetail(null); setDLoading(false); setErr(e.message); } });
  };

  /* Liste : (re)chargée à l’ouverture de la vue, au changement de recherche / filtre / page, ou après une annulation */
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const quiet = silent.current; silent.current = false;
    if (!quiet && !REDUCED) { setLoading(true); setAnim(false); setDLoading(true); }
    setErr("");
    factures(c.slug, { q, filtre: flt, page }).then((d) => {
      if (!alive) return;
      setList(d); setLoading(false); setAnim(!quiet);
      if (d.page !== page) setPage(d.page);
      const id = d.items.some((f) => f.id === selRef.current) ? selRef.current : d.items[0]?.id || 0;   // sélection toujours valide
      setSel(id);
      if (id) loadDetail(id, false); else { setDetail(null); setDLoading(false); }
    }).catch((e) => { if (alive) { setErr(e.message); setLoading(false); setDLoading(false); } });
    return () => { alive = false; };
  }, [active, c.slug, q, flt, page, tick]);

  const pick = (id) => { if (id === sel) return; setSel(id); setAnim(false); loadDetail(id); };
  const items = list?.items || [], pages = list?.pages || 1, a = (page - 1) * 10;
  const busy = loading && !REDUCED;
  const cancelled = detail?.annulation;

  return (
    <div className="view" id="view-hist" hidden={!active}>
      <div className="h-head">
        <div><h1>Historique</h1><p>Retrouvez les factures de l’espace {c.label}, consultez leur détail ou annulez une erreur.</p></div>
      </div>
      <div className="h-work">
        <section className="h-panel h-list">
          <div className="sw"><IcSearch aria-hidden="true" /><input className="h-search" id="h-search" type="search" aria-label="Rechercher une facture" placeholder="Rechercher par numéro de facture…" value={q} onChange={(e) => { setQ(e.target.value.trim().toLowerCase()); setPage(1); }} /></div>
          <div className="h-sub">
            <span id="h-count">{busy ? "Chargement…" : `Toutes les factures (${list?.total ?? 0})`}</span>
            <select id="h-filter" aria-label="Filtrer par date" value={flt} onChange={(e) => { setFlt(e.target.value); setPage(1); }}><option value="all">Toutes les dates</option><option value="today">Aujourd’hui</option><option value="yesterday">Hier</option></select>
          </div>
          <ul className={"h-rows" + (anim && !busy ? " anim" : "")} id="h-rows" aria-busy={busy ? "true" : undefined}>
            {busy ? <SkRows /> : items.length ? items.map((f, i) => (
              <li className={"h-row" + (f.id === sel ? " sel" : "")} style={{ "--i": i }} key={f.id} onClick={() => pick(f.id)}><b>#{f.numero}</b><span className="when">{day(f.date)}, {hm(f.date)}</span><span className="amt">{fmt(f.total)} FCFA</span>{f.statut === "annulee" ? <span className="h-no">Annulée</span> : <span className="h-ok">Payée</span>}<span className="chev"><IcNext aria-hidden="true" /></span></li>))
              : err ? <li><ErrorState message={err} onRetry={() => setTick((t) => t + 1)} /></li> : <li className="h-empty">Aucune facture ne correspond à votre recherche.</li>}
          </ul>
          <div className="h-pager"><span id="h-range">{busy ? "" : items.length ? `Affichage ${a + 1} – ${a + items.length} sur ${list.total} factures` : "Affichage 0 facture"}</span>
            <div className="h-pc"><button id="h-prev" aria-label="Page précédente" disabled={busy || page <= 1} onClick={() => { setPage(page - 1); }}><IcPrev aria-hidden="true" /></button><span id="h-page">{page} / {pages}</span><button id="h-next" aria-label="Page suivante" disabled={busy || page >= pages} onClick={() => { setPage(page + 1); }}><IcNext aria-hidden="true" /></button></div>
          </div>
        </section>
        <aside className="h-panel h-detail">
          <div className={"h-paper" + (busy || dLoading ? "" : " swap")} id="h-paper" key={busy || dLoading ? "sk" : (detail?.id || 0) + (cancelled ? "x" : "")}>
            {busy || dLoading ? <SkDetail /> : detail ? <FactureDetail f={detail} space={c} /> : <p className="h-empty">Sélectionnez une facture dans la liste pour afficher son détail.</p>}
          </div>
          <div className="h-cancel-bar" id="h-foot" hidden={busy || dLoading || !detail}>
            {cancelled ? <button className="h-btn" type="button" disabled>Facture déjà annulée</button> : canCancel ? <button className="h-btn" type="button" id="h-cancel" onClick={() => setDlg(true)}>Annuler la facture</button> : <button className="h-btn" type="button" disabled title="Action réservée au gérant ou à un compte autorisé">Annulation non autorisée</button>}
          </div>
        </aside>
      </div>
      {dlg && detail && <CancelDialog f={detail} onClose={() => setDlg(false)} onConfirm={async (reason) => {
        const f = await annulerFacture(c.slug, detail.id, reason);
        setDetail(f); setDlg(false); silent.current = true; setTick((t) => t + 1);   // la liste et le détail passent à « Annulée »
      }} />}
    </div>
  );
}
