/* Squelettes affichés pendant le premier chargement */
export default function DirectionSkeleton() {
  return (
    <div className="dr-body" aria-busy="true" aria-label="Chargement des statistiques">
      <div className="dr-kpis">{[0, 1, 2, 3].map((i) => <div className="dr-card" key={i}><i className="dr-sk circ" style={{ width: 42, height: 42 }} /><i className="dr-sk" style={{ width: "50%" }} /><i className="dr-sk" style={{ width: "80%", height: 20 }} /></div>)}</div>
      <section className="dr-card"><i className="dr-sk" style={{ width: "30%", height: 16 }} /><i className="dr-sk" style={{ height: 200, marginTop: 16 }} /></section>
      <div className="dr-spaces">{[0, 1, 2].map((i) => <div className="dr-card" key={i}><i className="dr-sk" style={{ width: "40%" }} /><i className="dr-sk" style={{ width: "70%", height: 24 }} /><i className="dr-sk" /></div>)}</div>
    </div>
  );
}
