import Counter from "../Counter";
import { fmt } from "../../utils";
import { metaOf } from "./meta";
import { Var } from "./DirectionKpis";

/* Statistiques de chaque espace (toujours les 3). Un clic filtre toute la page sur l'espace ; un second clic revient à « Tous ». */
export default function SpaceStats({ d, onPick }) {
  const tous = d.espace === "tous";
  return (
    <section>
      <div className="dr-card-head dr-sec-head"><div><h2>Statistiques par espace</h2><p className="dr-hint">Cliquez sur un espace pour filtrer toute la page.</p></div></div>
      <div className="dr-spaces">
        {d.parEspace.map((s) => {
          const m = metaOf(s.slug), I = m.Icon, sel = d.espace === s.slug;
          return (
            <button type="button" key={s.slug} className={"dr-card dr-sp" + (sel ? " sel" : "") + (!tous && !sel ? " dim" : "")} aria-pressed={sel} aria-label={"Filtrer sur " + s.nom} onClick={() => onPick(sel ? "tous" : s.slug)}>
              <span className="dr-sp-top"><span className="dr-sp-ico" style={{ background: m.col }}><I aria-hidden="true" /></span><b className="dr-sp-n">{s.nom}</b></span>
              <Counter tag="span" className="dr-sp-ca" value={s.ca} suffix=" FCFA" bump={false} />
              <span className="dr-meter" aria-hidden="true"><u style={{ width: s.part + "%", background: m.col }} /></span>
              <span className="dr-sp-meta"><span>{String(s.part).replace(".", ",")} % du total</span><span>{fmt(s.nb)} {m.unite}</span><span><Var v={s.variation} /></span></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
