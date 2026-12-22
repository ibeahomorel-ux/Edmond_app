import { useCallback, useEffect, useMemo, useState } from "react";
import {
  categoriesProduits,
  creerCatProduit,
  modifierCatProduit,
  supprimerCatProduit,
  produitsAdmin,
  creerProduit,
  modifierProduit,
} from "../../services/admin/api";
import { IcPlus, IcSearch } from "../../services/admin/icons";
import { useFlash } from "../../services/admin/useFlash";
import { useSpacesAdmin } from "../../services/admin/useSpaces";
import ErrorState from "./ErrorState";
import CrudDialog from "./CrudDialog";
import SkeletonRows from "./SkeletonRows";

const fcfa = (n) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ") + " FCFA";

/* Produits : catégories (boissons, plats…) puis produits avec leur prix et les espaces où ils se vendent */
export default function AdminProducts() {
  const allSpaces = useSpacesAdmin();
  const productSpaces = useMemo(
    () => allSpaces.filter((s) => s.type === "produits").map((s) => ({ v: s.slug, l: s.label })),
    [allSpaces]
  );
  const nomEspace = (slug) => productSpaces.find((e) => e.v === slug)?.l || slug;

  const [cats, setCats] = useState(null);
  const [prods, setProds] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [dlg, setDlg] = useState(null);
  const [filter, setFilter] = useState(0);
  const [q, setQ] = useState("");

  const load = useCallback(() => {
    setErr("");
    return Promise.all([categoriesProduits(), produitsAdmin()])
      .then(([c, p]) => {
        setCats(c);
        setProds(p);
      })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flashC = useFlash(cats);
  const flashP = useFlash(prods);

  const run = async (fn) => {
    setMsg("");
    try {
      await fn();
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const fCat = [{ k: "nom", label: "Nom de la catégorie", type: "text", ph: "ex. Boissons", required: true }];
  const fProd = [
    { k: "nom", label: "Nom du produit", type: "text", ph: "ex. Jus naturel", required: true },
    {
      k: "cat",
      label: "Catégorie",
      type: "select",
      options: (cats || []).map((c) => ({ v: c.id, l: c.nom })),
      required: true,
    },
    { k: "prix", label: "Prix (FCFA)", type: "number", ph: "1500", required: true, min: 1 },
    { k: "espaces", label: "Vendu à", type: "checks", options: productSpaces, required: true },
  ];
  const list = (prods || []).filter(
    (p) => (!filter || p.cat === filter) && p.nom.toLowerCase().includes(q.toLowerCase())
  );

  if (err) return <ErrorState message={err} onRetry={load} />;

  return (
    <section aria-label="Produits">
      {msg && <p className="adm-msg" role="alert">{msg}</p>}
      <div className="adm-block">
        <div className="adm-bar">
          <h2>
            Catégories de produits
            <span className="adm-sub">Boissons, plats, desserts…</span>
          </h2>
          <button type="button" className="adm-btn adm-primary" onClick={() => setDlg({ t: "cat" })}>
            <IcPlus className="adm-i" aria-hidden="true" />
            Ajouter une catégorie
          </button>
        </div>
        <div className="adm-card" aria-busy={!cats}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Catégorie</th>
                <th>Produits</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!cats ? (
                <SkeletonRows widths={[110, 40, 160]} rows={4} />
              ) : (
                cats.map((c, i) => (
                  <tr key={c.id} style={{ "--i": i }} className={flashC.has(c.id) ? "adm-upd" : ""}>
                    <td><b>{c.nom}</b></td>
                    <td>{c.nb}</td>
                    <td className="adm-act">
                      <button type="button" className="adm-btn" onClick={() => setDlg({ t: "cat", v: c })}>
                        Modifier
                      </button>
                      <button type="button" className="adm-btn" onClick={() => run(() => supprimerCatProduit(c.id))}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {cats && !cats.length && (
                <tr>
                  <td colSpan="3" className="adm-empty">Aucune catégorie.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="adm-block">
        <div className="adm-bar">
          <h2>
            Produits
            <span className="adm-sub">
              Chaque produit a son prix et peut être vendu sur un ou plusieurs espaces produits.
            </span>
          </h2>
          <label className="adm-search">
            <IcSearch className="adm-i" aria-hidden="true" />
            <input
              type="search"
              placeholder="Rechercher un produit"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select
            className="adm-sel"
            aria-label="Filtrer par catégorie"
            value={filter}
            onChange={(e) => setFilter(+e.target.value)}
          >
            <option value={0}>Toutes les catégories</option>
            {(cats || []).map((c) => (
              <option key={c.id} value={c.id}>{c.nom}</option>
            ))}
          </select>
          <button
            type="button"
            className="adm-btn adm-primary"
            disabled={!cats?.length || !productSpaces.length}
            onClick={() => setDlg({ t: "prod" })}
          >
            <IcPlus className="adm-i" aria-hidden="true" />
            Ajouter un produit
          </button>
        </div>
        <div className="adm-card" aria-busy={!prods}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Produit</th>
                <th>Catégorie</th>
                <th>Prix</th>
                <th>Vendu à</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!prods ? (
                <SkeletonRows widths={[130, 80, 90, 130, 70, 140]} />
              ) : (
                list.map((p, i) => (
                  <tr
                    key={p.id}
                    style={{ "--i": Math.min(i, 12) }}
                    className={(p.actif ? "" : "adm-off ") + (flashP.has(p.id) ? "adm-upd" : "")}
                  >
                    <td><b>{p.nom}</b></td>
                    <td><span className="adm-chip">{p.catNom}</span></td>
                    <td className="adm-price">{fcfa(p.prix)}</td>
                    <td>
                      {p.espaces.map((s) => (
                        <span className="adm-chip" key={s}>{nomEspace(s)}</span>
                      ))}
                    </td>
                    <td>
                      <span className={"adm-pill " + (p.actif ? "adm-ok" : "adm-no")}>
                        {p.actif ? "En vente" : "Retiré"}
                      </span>
                    </td>
                    <td className="adm-act">
                      <button type="button" className="adm-btn" onClick={() => setDlg({ t: "prod", v: p })}>
                        Modifier
                      </button>
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => run(() => modifierProduit(p.id, { actif: !p.actif }))}
                      >
                        {p.actif ? "Retirer" : "Remettre"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {prods && !list.length && (
                <tr>
                  <td colSpan="6" className="adm-empty">Aucun produit.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dlg?.t === "cat" && (
        <CrudDialog
          title={dlg.v ? "Modifier la catégorie" : "Ajouter une catégorie de produits"}
          fields={fCat}
          initial={dlg.v || {}}
          onClose={() => setDlg(null)}
          onSave={async (v) => {
            await (dlg.v ? modifierCatProduit(dlg.v.id, v) : creerCatProduit(v));
            await load();
          }}
        />
      )}
      {dlg?.t === "prod" && (
        <CrudDialog
          title={dlg.v ? "Modifier le produit" : "Ajouter un produit"}
          fields={fProd}
          initial={dlg.v || { cat: cats[0].id, espaces: productSpaces.map((s) => s.v) }}
          onClose={() => setDlg(null)}
          note={
            dlg.v
              ? "Un changement de prix ne modifie pas les factures déjà émises."
              : "Un même produit peut être vendu sur plusieurs espaces."
          }
          onSave={async (v) => {
            await (dlg.v
              ? modifierProduit(dlg.v.id, { nom: v.nom, cat: v.cat, prix: v.prix, espaces: v.espaces, actif: dlg.v.actif })
              : creerProduit(v));
            await load();
          }}
        />
      )}
    </section>
  );
}
