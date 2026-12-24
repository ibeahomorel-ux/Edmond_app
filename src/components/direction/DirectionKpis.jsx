import Counter from "../Counter";
import { pct } from "../../utils";
import { IcWallet, IcReceipt, IcCart, IcBed } from "../../icons";

const Var = ({ v }) => <span className={"dr-var " + (v >= 0 ? "up" : "down")}>{pct(v)}</span>;

function Spark({ data }) {
  const mx = Math.max(...data), mn = Math.min(...data), k = mx === mn ? 1 : mx - mn, s = data.length > 1 ? 84 / (data.length - 1) : 0;
  return (
    <svg className="dr-spark" viewBox="0 0 90 28" aria-hidden="true">
      <polyline pathLength="1" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        points={data.map((v, i) => `${3 + i * s},${26 - (v - mn) / k * 24}`).join(" ")} />
    </svg>
  );
}

function Kpi({ Icon, titre, value, suffix, foot }) {
  return (
    <article className="dr-card dr-kpi">
      <span className="dr-kico"><Icon aria-hidden="true" /></span>
      <small>{titre}</small>
      <Counter tag="b" value={value} suffix={suffix} bump={false} />
      <div className="dr-kfoot">{foot}</div>
    </article>
  );
}

/* 4 indicateurs : chiffre d'affaires, factures (ou séjours), panier moyen, occupation (si l'espace concerne les chambres) */
export default function DirectionKpis({ d }) {
  const tous = d.espace === "tous";
  return (
    <div className="dr-kpis">
      <Kpi Icon={IcWallet} titre={"Chiffre d’affaires" + (tous ? " global" : "")} value={d.ca.n} suffix=" FCFA"
        foot={<><span><Var v={d.ca.var} />vs période précédente</span>{d.ca.spark.length > 1 && <Spark data={d.ca.spark} />}</>} />
      <Kpi Icon={IcReceipt} titre={d.espace === "reception" ? "Séjours facturés" : "Factures payées"} value={d.factures.n}
        foot={<span><Var v={d.factures.var} />vs précédente</span>} />
      <Kpi Icon={IcCart} titre="Panier moyen" value={d.panier.n} suffix=" FCFA" foot={<span><Var v={d.panier.var} />vs précédente</span>} />
      {d.occupation && <Kpi Icon={IcBed} titre="Occupation des chambres" value={d.occupation.taux} suffix=" %" foot={<span>{d.occupation.occupees} occupées sur {d.occupation.total}</span>} />}
    </div>
  );
}
export { Var };
