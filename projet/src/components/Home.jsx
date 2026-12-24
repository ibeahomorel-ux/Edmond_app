import { IcReception, IcLounge, IcTerrasse, IcArrowRight, IcChart } from "../icons";

const ICONS = { reception: IcReception, lounge: IcLounge, terrasse: IcTerrasse };

/* Page d’accueil : choix de l’espace de travail */
export default function Home({ spaces, onChoose, onDirection }) {
  return (
    <section className="home" id="view-home" aria-label="Accueil">
      <main className="home-main">
        <div className="home-intro">
          <h1>Bienvenue sur <span className="brand brand-inline" aria-label="Espace Pro">
            <span className="brand-full" aria-hidden="true">Espace<em>Pro</em></span></span></h1>
          <p>Plateforme de <b>caisse et de facturation</b> pour la <b>réception</b>, le <b>lounge-bar</b> et la <b>terrasse</b>.<br />Choisissez votre espace de travail pour commencer.</p>
        </div>
        <div className="home-cards cards-4" role="group" aria-label="Espaces de travail">
          {spaces.map((s) => (
            <div className="space" key={s.slug} onClick={() => onChoose(s)}>
              <span className="ico" aria-hidden="true">{(() => { const I = ICONS[s.icone] || IcReception; return <I />; })()}</span>
              <span className="space-name">{s.titre}</span>
              <span className="space-desc">{s.description}</span>
              <button type="button" className="space-btn"><span>Accéder</span><IcArrowRight aria-hidden="true" /></button>
            </div>
          ))}
          {/* Direction : même carte que les espaces (mêmes classes, même animation) */}
          <div className="space" onClick={onDirection}>
            <span className="ico" aria-hidden="true"><IcChart /></span>
            <span className="space-name">Espace direction</span>
            <span className="space-desc">Suivez le chiffre d’affaires, le stock et l’occupation des chambres de tout l’hôtel.</span>
            <button type="button" className="space-btn"><span>Accéder</span><IcArrowRight aria-hidden="true" /></button>
          </div>
        </div>
      </main>
    </section>
  );
}
