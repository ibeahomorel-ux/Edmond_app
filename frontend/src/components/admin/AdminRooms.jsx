import { useCallback, useEffect, useState } from "react";
import {
  categoriesChambres,
  creerCatChambre,
  modifierCatChambre,
  supprimerCatChambre,
  chambres,
  creerChambre,
  modifierChambre,
} from "../../services/admin/api";
import { IcPlus } from "../../services/admin/icons";
import { useFlash } from "../../services/admin/useFlash";
import ErrorState from "./ErrorState";
import CrudDialog from "./CrudDialog";
import SkeletonRows from "./SkeletonRows";

const fcfa = (n) => n.toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ") + " FCFA";

/* Chambres : on crée d'abord les catégories avec leur prix par nuit, puis chaque chambre avec son numéro.
   Le prix d'une chambre est celui de sa catégorie (calculé par le serveur, jamais saisi). */
export default function AdminRooms() {
  const [cats, setCats] = useState(null);
  const [rooms, setRooms] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [dlg, setDlg] = useState(null);
  const [filter, setFilter] = useState(0);

  const load = useCallback(() => {
    setErr("");
    return Promise.all([categoriesChambres(), chambres()])
      .then(([c, r]) => {
        setCats(c);
        setRooms(r);
      })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const flashC = useFlash(cats);
  const flashR = useFlash(rooms);

  const run = async (fn) => {
    setMsg("");
    try {
      await fn();
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  const fCat = [
    { k: "nom", label: "Nom de la catégorie", type: "text", ph: "ex. Standard", required: true },
    { k: "prix", label: "Prix par nuit (FCFA)", type: "number", ph: "25000", required: true, min: 1 },
  ];
  const fRoom = [
    { k: "num", label: "Numéro de la chambre", type: "text", ph: "ex. 107", required: true },
    {
      k: "cat",
      label: "Catégorie",
      type: "select",
      options: (cats || []).map((c) => ({ v: c.id, l: c.nom })),
      required: true,
    },
  ];
  const list = (rooms || [])
    .filter((r) => !filter || r.cat === filter)
    .sort((a, b) => String(a.num).localeCompare(String(b.num), "fr", { numeric: true }));

  if (err) return <ErrorState message={err} onRetry={load} />;

  return (
    <section aria-label="Chambres">
      {msg && <p className="adm-msg" role="alert">{msg}</p>}
      <div className="adm-block">
        <div className="adm-bar">
          <h2>
            Catégories de chambres
            <span className="adm-sub">
              Le prix se définit ici : toutes les chambres de la catégorie le reprennent automatiquement.
            </span>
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
                <th>Prix par nuit</th>
                <th>Chambres</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!cats ? (
                <SkeletonRows widths={[110, 100, 40, 160]} rows={4} />
              ) : (
                cats.map((c, i) => (
                  <tr key={c.id} style={{ "--i": i }} className={flashC.has(c.id) ? "adm-upd" : ""}>
                    <td><b>{c.nom}</b></td>
                    <td className="adm-price">{fcfa(c.prix)}</td>
                    <td>{c.nb}</td>
                    <td className="adm-act">
                      <button type="button" className="adm-btn" onClick={() => setDlg({ t: "cat", v: c })}>
                        Modifier
                      </button>
                      <button type="button" className="adm-btn" onClick={() => run(() => supprimerCatChambre(c.id))}>
                        Supprimer
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {cats && !cats.length && (
                <tr>
                  <td colSpan="4" className="adm-empty">Aucune catégorie.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="adm-block">
        <div className="adm-bar">
          <h2>
            Chambres
            <span className="adm-sub">{rooms ? `${rooms.length} chambres au total` : " "}</span>
          </h2>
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
            disabled={!cats?.length}
            onClick={() => setDlg({ t: "room" })}
          >
            <IcPlus className="adm-i" aria-hidden="true" />
            Ajouter une chambre
          </button>
        </div>
        <div className="adm-card" aria-busy={!rooms}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Numéro</th>
                <th>Catégorie</th>
                <th>Prix par nuit</th>
                <th>Statut</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!rooms ? (
                <SkeletonRows widths={[50, 90, 110, 90, 200]} />
              ) : (
                list.map((r, i) => (
                  <tr
                    key={r.id}
                    style={{ "--i": Math.min(i, 12) }}
                    className={(r.dispo ? "" : "adm-off ") + (flashR.has(r.id) ? "adm-upd" : "")}
                  >
                    <td><b>{r.num}</b></td>
                    <td><span className="adm-chip">{r.catNom}</span></td>
                    <td className="adm-price">
                      {fcfa(r.prix)}
                      <span className="adm-auto">automatique</span>
                    </td>
                    <td>
                      <span className={"adm-pill " + (r.dispo ? "adm-ok" : "adm-no")}>
                        {r.dispo ? "Disponible" : "Indisponible"}
                      </span>
                    </td>
                    <td className="adm-act">
                      <button type="button" className="adm-btn" onClick={() => setDlg({ t: "room", v: r })}>
                        Modifier
                      </button>
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => run(() => modifierChambre(r.id, { dispo: !r.dispo }))}
                      >
                        {r.dispo ? "Rendre indisponible" : "Rendre disponible"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {rooms && !list.length && (
                <tr>
                  <td colSpan="5" className="adm-empty">Aucune chambre.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dlg?.t === "cat" && (
        <CrudDialog
          title={dlg.v ? "Modifier la catégorie" : "Ajouter une catégorie de chambres"}
          fields={fCat}
          initial={dlg.v || {}}
          onClose={() => setDlg(null)}
          note={
            dlg.v
              ? "Le nouveau prix s’applique à toutes les chambres de la catégorie. Les factures déjà émises ne changent pas."
              : "Le prix sera appliqué automatiquement à toutes les chambres de cette catégorie."
          }
          onSave={async (v) => {
            await (dlg.v ? modifierCatChambre(dlg.v.id, v) : creerCatChambre(v));
            await load();
          }}
        />
      )}
      {dlg?.t === "room" && (
        <CrudDialog
          title={dlg.v ? "Modifier la chambre" : "Ajouter une chambre"}
          fields={fRoom}
          initial={dlg.v || { cat: cats[0].id }}
          onClose={() => setDlg(null)}
          note="Le prix de la chambre est celui de sa catégorie : il n’est pas saisi ici."
          onSave={async (v) => {
            await (dlg.v
              ? modifierChambre(dlg.v.id, { num: v.num, cat: v.cat, dispo: dlg.v.dispo })
              : creerChambre(v));
            await load();
          }}
        />
      )}
    </section>
  );
}
