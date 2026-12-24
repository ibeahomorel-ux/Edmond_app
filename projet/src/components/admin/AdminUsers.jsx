import { useCallback, useEffect, useState } from "react";
import { utilisateurs, modifierUtilisateur } from "../../services/adminApi";
import { ROLES } from "../../services/adminMappers";
import { useSpacesAdmin } from "./useSpaces";
import { IcPlus, IcSearch } from "../../icons";
import ErrorState from "./ErrorState";
import UserDialog from "./UserDialog";
import SkeletonRows from "./SkeletonRows";
import { useFlash } from "./useFlash";

const when = (d) => (d ? d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }) + " · " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "Jamais");

export default function AdminUsers({ me }) {
  const spaces = useSpacesAdmin();
  const [list, setList] = useState(null), [err, setErr] = useState(""), [q, setQ] = useState(""), [edit, setEdit] = useState(null), [msg, setMsg] = useState("");
  const load = useCallback(() => {
    setErr("");
    utilisateurs({ q }).then(setList).catch((e) => setErr(e.message));
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const flash = useFlash(list);
  const label = (slug) => spaces.find((s) => s.slug === slug)?.label || slug;
  const toggle = async (u) => {
    setMsg("");
    try { await modifierUtilisateur(u.id, { ...u, actif: !u.actif }); load(); } catch (e) { setMsg(e.message); }
  };
  const done = () => { setEdit(null); load(); };

  return (
    <section aria-label="Utilisateurs">
      <div className="adm-bar">
        <h1>Utilisateurs</h1>
        <label className="adm-search"><IcSearch aria-hidden="true" /><input type="search" placeholder="Rechercher un nom ou un identifiant" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button className="adm-btn adm-primary" onClick={() => setEdit({})}><IcPlus aria-hidden="true" />Ajouter un utilisateur</button>
      </div>
      {msg && <p className="adm-msg" role="alert">{msg}</p>}
      {err ? <ErrorState message={err} onRetry={load} /> : (
        <div className="adm-card" aria-busy={!list}>
          <table className="adm-table">
            <thead><tr><th>Utilisateur</th><th>Rôle</th><th>Accès aux espaces</th><th>Annuler des factures</th><th>Dernière connexion</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {!list && <SkeletonRows widths={[130, 80, 150, 60, 110, 60, 160]} />}
              {list?.map((u, i) => (
                <tr key={u.id} style={{ "--i": Math.min(i, 12) }} className={(u.actif ? "" : "adm-off ") + (flash.has(u.id) ? "adm-upd" : "")}>
                  <td><b>{u.nom}</b><small>@{u.identifiant}</small></td>
                  <td>{ROLES[u.role]}</td>
                  <td>{u.role === "admin" ? <span className="adm-chip">Administration</span> : u.role === "directeur" ? <span className="adm-chip">Tous (lecture)</span> : u.espaces.map((s) => <span className="adm-chip" key={s}>{label(s)}</span>)}</td>
                  <td>{["receptionniste", "commercial"].includes(u.role) ? <span className={"adm-pill " + (u.annulation ? "adm-ok" : "adm-no")}>{u.annulation ? "Autorisé" : "Non"}</span> : "—"}</td>
                  <td>{when(u.derniere)}</td>
                  <td><span className={"adm-pill " + (u.actif ? "adm-ok" : "adm-no")}>{u.actif ? "Actif" : "Désactivé"}</span></td>
                  <td className="adm-act">
                    <button className="adm-btn" onClick={() => setEdit(u)}>Modifier</button>
                    <button className="adm-btn" disabled={u.id === me.id} onClick={() => toggle(u)}>{u.actif ? "Désactiver" : "Réactiver"}</button>
                  </td>
                </tr>
              ))}
              {list && !list.length && <tr><td colSpan="7" className="adm-empty">Aucun utilisateur.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {edit && <UserDialog user={edit} spaces={spaces} onClose={() => setEdit(null)} onDone={done} />}
    </section>
  );
}
