import { fmt } from "../../utils";
import { ProductIcon } from "../../icons";

const SEUIL_BAS = 8;

/* Stock des espaces de vente, présenté comme la liste des factures de l'historique : lignes défilantes DANS la carte
   (la page ne bouge pas). Reçues / vendues sur la période ; disponible = stock actuel. Lecture seule. */
export default function StockTable({ rows, espaces }) {
  const nom = (slug) => espaces.find((s) => s.slug === slug)?.nom || slug;
  const mx = Math.max(1, ...rows.map((r) => r.dispo));
  return (
    <section className="dr-card dr-stock">
      <div className="dr-card-head"><div><h2>Indicateurs de stock</h2><p className="dr-sub">Reçues et vendues sur la période ; disponible = stock actuel</p></div><span className="dr-pill">{rows.length} produits</span></div>
      {rows.length === 0 ? <p className="dr-empty">Aucun produit en stock sur cet espace.</p> : (
        <>
          <div className="dr-srow dr-shead" aria-hidden="true"><span>Produit</span><span>Espace</span><span className="num">Reçues</span><span className="num">Vendues</span><span className="num">Disponible</span></div>
          <ul className="dr-srows" tabIndex={0} aria-label="Liste des produits en stock">
            {rows.map((r, i) => (
              <li className="dr-srow" key={r.espace + r.produit} style={{ "--i": Math.min(i, 12) }}>
                <span className="dr-sprod"><span className="dr-pic"><ProductIcon name={r.produit} /></span><span><b>{r.produit}</b><small>{r.categorie}</small></span></span>
                <span><span className="dr-chip">{nom(r.espace)}</span></span>
                <span className="num" data-l="Reçues">{fmt(r.recu)}</span>
                <span className="num" data-l="Vendues">{fmt(r.vendu)}</span>
                <span className="num dr-stk" data-l="Disponible">
                  {r.dispo === 0 ? <span className="dr-flag out">Rupture</span> : r.dispo <= SEUIL_BAS ? <span className="dr-flag low">Stock bas</span> : null}
                  <span className="dr-meter"><u style={{ width: r.dispo / mx * 100 + "%", background: r.dispo <= SEUIL_BAS ? "var(--warn)" : "var(--primary)" }} /></span><b>{r.dispo}</b>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
