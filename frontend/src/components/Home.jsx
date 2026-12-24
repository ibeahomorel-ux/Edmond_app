import { IcReception, IcLounge, IcTerrasse, IcArrowRight, IcChart } from "../icons";
import { useHotel } from "../context";

const ICONS = { reception: IcReception, lounge: IcLounge, terrasse: IcTerrasse, direction: IcChart };

/* Page d’accueil : choix de l’espace de travail (données issues de la base de données) */
export default function Home({ spaces, onChoose, onDirection }) {
  const hotel = useHotel();
  const hasDirectionInDb = spaces.some((s) => s.isDirection || s.slug === "direction" || s.type === "direction");
  return (
    <section className="home" id="view-home" aria-label="Accueil">
      <main className="home-main">
        <div className="home-intro">
          <h1>Bienvenue sur <span className="brand brand-inline" aria-label="Espace Pro"><span className="brand-full" aria-hidden="true">Espace<em>Pro</em></span></span></h1>
          <p className="home-lead">
           Sélectionnez votre espace pour commencer.
          </p>
        </div>
        <div className="home-cards cards-4" role="group" aria-label="Espaces de travail">
          {spaces.map((s) => {
            const isDir = s.isDirection || s.slug === "direction" || s.type === "direction";
            const Icon = ICONS[s.icone] || (isDir ? IcChart : IcReception);
            return (
              <div className="space" key={s.slug} onClick={() => (isDir ? onDirection(s) : onChoose(s))}>
                <span className="ico" aria-hidden="true"><Icon /></span>
                <span className="space-name">{s.titre}</span>
                <span className="space-desc">{s.description}</span>
                <button type="button" className="space-btn"><span>Accéder</span><IcArrowRight aria-hidden="true" /></button>
              </div>
            );
          })}
          {!hasDirectionInDb && (
            <div className="space" onClick={() => onDirection()}>
              <span className="ico" aria-hidden="true"><IcChart /></span>
              <span className="space-name">Espace direction</span>
              <span className="space-desc">Consultez les statistiques de votre établissement</span>
              <button type="button" className="space-btn"><span>Accéder</span><IcArrowRight aria-hidden="true" /></button>
            </div>
          )}
        </div>
        <p className="home-note">Chaque espace dispose d’un accès sécurisé adapté à votre rôle.</p>
      </main>
    </section>
  );
}
