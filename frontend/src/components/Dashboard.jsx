import { KPI_ICONS, ProductIcon, IcPlus } from "../icons";
import { useEffect, useRef, useState } from "react";
import { tableauDeBord, evolution } from "../services/api";
import { fmt, pct, REDUCED } from "../utils";
import ErrorState from "./ErrorState";
import Counter from "./Counter";

const W = 800, H = 190, PAD = 18, BLUE = "#2f5be7";
const COL = [BLUE, "#1b2f66", "#8fa8ee", "#c9d1e3"], C = 2 * Math.PI * 46;

function Spark({ a }) {
  const mx = Math.max(...a), mn = Math.min(...a), k = mx === mn ? 1 : mx - mn;
  return <svg className="d-spark" viewBox="0 0 90 28"><polyline pathLength="1" fill="none" stroke={BLUE} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={a.map((v, i) => `${i * 15},${26 - (v - mn) / k * 24}`).join(" ")} /></svg>;
}

/* Courbe du chiffre d’affaires : survol = repère + info-bulle */
function Chart({ d, loading }) {
  const n = d.points.length, v = d.points.map((p) => p.valeur);
  const [hv, setHv] = useState(n - 1);
  useEffect(() => setHv(n - 1), [d]);
  const mx = Math.max(...v) * 1.12, mn = Math.min(...v) * .8, span = mx - mn || 1;
  const X = (i) => n < 2 ? W / 2 : PAD + i * (W - 2 * PAD) / (n - 1), Y = (val) => H - PAD - (val - mn) / span * (H - 2 * PAD);
  let line = `M${X(0)},${Y(v[0])}`;
  for (let i = 1; i < n; i++) { const m = (X(i - 1) + X(i)) / 2; line += ` C${m},${Y(v[i - 1])} ${m},${Y(v[i])} ${X(i)},${Y(v[i])}`; }
  const i = Math.min(hv, n - 1), x = X(i);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width * W;
    setHv(n < 2 ? 0 : Math.max(0, Math.min(n - 1, Math.round((fx - PAD) / ((W - 2 * PAD) / (n - 1))))));
  };
  return (
    <div className={"d-chart" + (loading ? " loading" : "")} id="d-chart">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ color: "var(--muted)" }} onPointerMove={move} key={d.periode}>
        <defs><linearGradient id="d-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} stopOpacity=".35" /><stop offset="1" stopColor={BLUE} stopOpacity="0" /></linearGradient></defs>
        {[.25, .5, .75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="currentColor" strokeOpacity=".14" strokeDasharray="4 4" />)}
        <path className="d-area" d={`${line} L${X(n - 1)},${H} L${X(0)},${H} Z`} fill="url(#d-g)" />
        <path className="d-line" pathLength="1" d={line} fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinecap="round" />
        <line id="d-vl" x1={x} x2={x} y1="0" y2={H} stroke={BLUE} strokeOpacity=".4" />
        <circle id="d-dot" cx={x} cy={Y(v[i])} r="5" fill="#fff" stroke={BLUE} strokeWidth="3" />
      </svg>
      <div className="d-tip" id="d-tip" style={{ left: Math.min(86, Math.max(14, x / W * 100)) + "%" }}>{d.points[i].long} : {fmt(v[i])} FCFA</div>
    </div>
  );
}

const SkKpi = () => <div className="d-card sk-kpi"><i className="sk circ40"></i><div><i className="sk" style={{ width: "55%" }}></i><i className="sk" style={{ width: "85%", height: 20 }}></i></div></div>;

/* Vue Tableau de bord : squelette à chaque ouverture, puis les données avec leurs animations d’entrée */
export default function Dashboard({ space, active, onNewSale }) {
  const [data, setData] = useState(null), [evo, setEvo] = useState(null), [per, setPer] = useState("jour");
  const [err, setErr] = useState(""), [retry, setRetry] = useState(0), [loading, setLoading] = useState(true), [chartLoading, setChartLoading] = useState(false), [run, setRun] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setLoading(true); setPer("jour"); setErr("");
    Promise.all([tableauDeBord(space.slug), evolution(space.slug, "jour")]).then(([d, e]) => { if (!alive) return; setData(d); setEvo(e); setLoading(false); setRun((r) => r + 1); })
      .catch((e) => { if (alive) { setErr(e.message); setLoading(false); } });
    return () => { alive = false; };
  }, [active, space.slug, retry]);

  const choose = (k) => {
    const prev = per; setPer(k); const my = ++seq.current; setChartLoading(!REDUCED);
    evolution(space.slug, k).then((e) => { if (my === seq.current) { setEvo(e); setChartLoading(false); } })
      .catch(() => { if (my === seq.current) { setChartLoading(false); setPer(prev); } });
  };

  let off = 0;
  const mix = data?.repartition;
  return (
    <div className="view" id="view-dash" hidden={!active}>
      <div className="h-head">
        <div><h1>Tableau de bord</h1><p>Suivez les ventes et les performances de l’espace {space.label} en temps réel.</p></div>
        <div className="h-actions"><button className="h-btn primary" id="d-new" onClick={onNewSale}><IcPlus aria-hidden="true" />Nouvelle vente</button></div>
      </div>
      {loading && !REDUCED ? (
        <div className="d-body d-skel" id="d-skel" aria-hidden="true">
          <div className="d-kpis"><SkKpi /><SkKpi /><SkKpi /></div>
          <section className="d-card"><i className="sk" style={{ width: "30%", height: 16 }}></i><i className="sk" style={{ width: "50%" }}></i><i className="sk" style={{ height: 190, marginTop: 16 }}></i></section>
          <div className="d-two">
            <section className="d-card"><i className="sk" style={{ width: "40%", height: 16 }}></i><i className="sk" style={{ height: 16, marginTop: 16 }}></i>{[0, 1, 2, 3].map((i) => <i key={i} className="sk" style={{ height: 16 }}></i>)}</section>
            <section className="d-card"><i className="sk" style={{ width: "40%", height: 16 }}></i><i className="sk circ" style={{ width: 140, height: 140, margin: "16px auto" }}></i></section>
          </div>
        </div>
      ) : err ? <ErrorState message={err} onRetry={() => setRetry((t) => t + 1)} /> : data && evo && (
        <div className="d-body" key={run}>
          <div className="d-kpis" id="d-kpis">
            {data.kpis.map((k) => (
              <article className="d-card d-kpi" key={k.key}><div className="d-ico">{(() => { const I = KPI_ICONS[k.ico] || KPI_ICONS.wallet; return <I aria-hidden="true" />; })()}</div><small>{k.label}</small>
                <Counter tag="b" value={k.value} suffix={k.suffix} bump={false} />
                <div className="d-kfoot"><span><span className={k.variation >= 0 ? "d-up" : "d-down"}>{pct(k.variation)}</span>{k.comparaison}</span><Spark a={k.spark} /></div></article>))}
          </div>
          <section className="d-card">
            <div className="d-card-head">
              <div><h2>Évolution du chiffre d’affaires</h2><p>Factures payées sur la période sélectionnée.</p></div>
              <div className="d-ctrl">
                <div className="d-seg" id="d-seg">{[["jour", "Jour"], ["semaine", "Semaine"], ["mois", "Mois"]].map(([k, l]) => <button key={k} className={per === k ? "on" : undefined} onClick={() => choose(k)}>{l}</button>)}</div>
                <span className="d-pill" id="d-period">{evo.periode}</span>
              </div>
            </div>
            <Chart d={evo} loading={chartLoading} />
            <div className="d-xl" id="d-xl">{evo.points.map((p) => <span key={p.court}>{p.court}</span>)}</div>
            <div className="d-total" id="d-total">Total période : <b>{fmt(evo.points.reduce((a, p) => a + p.valeur, 0))} FCFA</b> <span className="d-up">{evo.variation}</span></div>
          </section>
          <div className="d-two">
            <section className="d-card"><h2 id="d-top-title">{data.top.titre}</h2>
              {data.top.lignes.length ? (
                <ul className="d-top" id="d-top">{data.top.lignes.map((l, i) => <li key={l.nom}><span className="rk">{i + 1}</span><span><ProductIcon name={l.nom} /></span><div className="nm"><span>{l.nom}</span><i className="d-bar"><u style={{ width: l.pct + "%" }}></u></i></div><span className="qty">{l.quantite} {data.top.unite}</span><b>{fmt(l.montant)} FCFA</b><span className="pct">{l.pct}%</span></li>)}</ul>
              ) : (
                <p className="empty">Aucune vente enregistrée sur la période.</p>
              )}
            </section>
            <section className="d-card">
              <div className="d-card-head"><h2>Répartition des ventes</h2><span className="d-pill">Aujourd’hui</span></div>
              <div className="d-donut" id="d-donut">
                <svg viewBox="0 0 120 120" role="img" aria-label="Répartition des ventes">
                  {mix.lignes.map(({ nom: n, pct: p }, i) => { const l = C * p / 100, o = off; off += l; return <circle key={n} cx="60" cy="60" r="46" fill="none" stroke={COL[i]} strokeWidth="16" strokeDasharray={`${l} ${C - l}`} strokeDashoffset={-o} transform="rotate(-90 60 60)" />; })}
                  <text x="60" y="59" textAnchor="middle" fontSize="8" fontWeight="800" fill="currentColor">{fmt(mix.total)} FCFA</text>
                  <text x="60" y="71" textAnchor="middle" fontSize="7" fill="currentColor" opacity=".6">Total</text>
                </svg>
                <ul className="d-leg">{mix.lignes.map(({ nom: n, pct: p, montant: a }, i) => <li key={n}><i style={{ background: COL[i] }}></i>{n}<span>{p}% — {fmt(a)} FCFA</span></li>)}</ul>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
