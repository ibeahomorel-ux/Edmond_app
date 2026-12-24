import Dropdown from "./Dropdown";
import { IcGrid } from "../../icons";
import { metaOf, PERIODES, todayIso } from "./meta";

/* Filtres : menu « Espace » + onglets de période (journée, semaine, mois ou dates personnalisées) */
export default function DirectionFilters({ filtres, onChange, espaces, libelle, erreur }) {
  const set = (patch) => onChange({ ...filtres, ...patch });
  const options = [{ value: "tous", label: "Tous les espaces" }, ...espaces.map((s) => ({ value: s.slug, label: s.nom }))];
  return (
    <section className="dr-filters" aria-label="Filtres">
      <div className="dr-fgroup"><small>Espace</small>
        <Dropdown label="Espace" value={filtres.espace} options={options} onChange={(espace) => set({ espace })} icon={filtres.espace === "tous" ? IcGrid : metaOf(filtres.espace).Icon} />
      </div>
      <div className="dr-fgroup"><small id="dr-f-per">Période</small>
        <div className="dr-seg" role="group" aria-labelledby="dr-f-per">
          {PERIODES.map(([v, t]) => (
            <button key={v} type="button" className={filtres.periode === v ? "on" : ""} aria-pressed={filtres.periode === v} onClick={() => set({ periode: v })}>{t}</button>
          ))}
        </div>
      </div>
      {filtres.periode === "personnalisee" && (
        <div className="dr-dates">
          <label>Du <input type="date" value={filtres.du} max={todayIso()} onChange={(e) => set({ du: e.target.value })} /></label>
          <label>au <input type="date" value={filtres.au} max={todayIso()} onChange={(e) => set({ au: e.target.value })} /></label>
        </div>
      )}
      {libelle && <span className="dr-pill">{libelle}</span>}
      <p className="dr-ferr" role="alert">{erreur}</p>
    </section>
  );
}
