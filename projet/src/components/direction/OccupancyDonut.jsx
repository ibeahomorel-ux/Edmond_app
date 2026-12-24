/* Occupation actuelle des chambres (Réception) : anneau + une ligne par état avec sa part. La carte se remplit sur toute sa hauteur. */
const PARTS = [["disponibles", "Disponibles", "var(--dr-c3)"], ["occupees", "Occupées", "var(--dr-c1)"], ["indisponibles", "Indisponibles", "var(--dr-c2)"]];
const C = 2 * Math.PI * 46;

export default function OccupancyDonut({ o }) {
  let off = 0;
  return (
    <section className="dr-card dr-occ-card">
      <div className="dr-card-head"><div><h2>Occupation des chambres</h2><p className="dr-sub">Situation actuelle de la Réception</p></div><span className="dr-pill">Taux : {o.taux} %</span></div>
      <div className="dr-occ">
        <svg viewBox="0 0 120 120" role="img" aria-label={`Occupation des chambres : ${o.occupees} occupées sur ${o.total}`}>
          {PARTS.map(([k, , c]) => { const l = C * o[k] / o.total, x = off; off += l; return <circle key={k} className="dr-seg-c" cx="60" cy="60" r="46" fill="none" stroke={c} strokeWidth="16" strokeDasharray={`${l} ${C - l}`} strokeDashoffset={-x} transform="rotate(-90 60 60)" />; })}
          <text x="60" y="58" textAnchor="middle" fontSize="16" fontWeight="800" fill="currentColor">{o.total}</text>
          <text x="60" y="72" textAnchor="middle" fontSize="7" fill="currentColor" opacity=".6">chambres</text>
        </svg>
        <ul>
          {PARTS.map(([k, t, c]) => (
            <li key={k}><span className="dr-occ-l"><i style={{ background: c }} />{t}<b>{o[k]}</b></span>
              <span className="dr-meter" aria-hidden="true"><u style={{ width: o[k] / o.total * 100 + "%", background: c }} /></span></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
