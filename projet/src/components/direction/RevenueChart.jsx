import { useEffect, useState } from "react";
import { fmt } from "../../utils";

/* Courbe du chiffre d'affaires : même style que le tableau de bord des espaces (ligne bleue + aire dégradée + point survolé).
   La courbe montre le total de l'espace choisi (ou de tout l'hôtel) ; la répartition par espace est dans les cartes dessous. */
const W = 800, H = 190, PAD = 18, BLUE = "#2f5be7";

export default function RevenueChart({ d }) {
  const keys = d.espace === "tous" ? d.parEspace.map((s) => s.slug) : [d.espace];
  const pts = d.evolution.map((e) => ({ long: e.long, label: e.label, v: keys.reduce((a, k) => a + (e.valeurs[k] || 0), 0) }));
  const n = pts.length, v = pts.map((p) => p.v);
  const [hv, setHv] = useState(n - 1);
  useEffect(() => setHv(n - 1), [d, n]);
  const mx = Math.max(...v) * 1.12 || 1, mn = Math.min(...v) * .8, span = mx - mn || 1;
  const X = (i) => (n < 2 ? W / 2 : PAD + i * (W - 2 * PAD) / (n - 1)), Y = (val) => H - PAD - (val - mn) / span * (H - 2 * PAD);
  let line = `M${X(0)},${Y(v[0])}`;
  for (let i = 1; i < n; i++) { const m = (X(i - 1) + X(i)) / 2; line += ` C${m},${Y(v[i - 1])} ${m},${Y(v[i])} ${X(i)},${Y(v[i])}`; }
  const i = Math.min(hv, n - 1), x = X(i);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width * W;
    setHv(n < 2 ? 0 : Math.max(0, Math.min(n - 1, Math.round((fx - PAD) / ((W - 2 * PAD) / (n - 1))))));
  };

  return (
    <section className="dr-card">
      <div className="dr-card-head"><div><h2>Évolution du chiffre d’affaires</h2><p className="dr-sub">{d.periode.libelle}</p></div></div>
      <div className="dr-chart">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ color: "var(--muted)" }} onPointerMove={move} key={d.periode.libelle + d.espace} role="img" aria-label="Évolution du chiffre d’affaires">
          <defs><linearGradient id="dr-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={BLUE} stopOpacity=".35" /><stop offset="1" stopColor={BLUE} stopOpacity="0" /></linearGradient></defs>
          {[.25, .5, .75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="currentColor" strokeOpacity=".14" strokeDasharray="4 4" />)}
          <path className="dr-area" d={`${line} L${X(n - 1)},${H} L${X(0)},${H} Z`} fill="url(#dr-g)" />
          <path className="dr-line" pathLength="1" d={line} fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinecap="round" />
          <line x1={x} x2={x} y1="0" y2={H} stroke={BLUE} strokeOpacity=".4" />
          <circle cx={x} cy={Y(v[i])} r="5" fill="#fff" stroke={BLUE} strokeWidth="3" />
        </svg>
        <div className="dr-tip" style={{ left: x / W * 100 + "%", transform: x / W > .6 ? "translateX(-100%)" : x / W < .4 ? "translateX(0)" : "translateX(-50%)" }}>{pts[i].long} : {fmt(v[i])} FCFA</div>
      </div>
      <div className="dr-xl">{pts.map((p, k) => <span key={k}>{n > 12 && k % Math.ceil(n / 8) ? "" : p.label}</span>)}</div>
      <div className="dr-total">Total de la période : <b>{fmt(d.ca.n)} FCFA</b></div>
    </section>
  );
}
