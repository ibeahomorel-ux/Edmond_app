import { useCallback, useEffect, useState } from "react";
import { sessionsOuvertes, revoquerSession } from "../../services/admin/api";
import { ROLES } from "../../services/admin/mappers";
import { useSpacesAdmin } from "../../services/admin/useSpaces";
import ErrorState from "./ErrorState";
import SkeletonRows from "./SkeletonRows";

const ago = (d) => {
  if (!d) return "—";
  const m = Math.max(0, Math.round((Date.now() - d) / 60000));
  return m < 1
    ? "à l’instant"
    : m < 60
      ? `il y a ${m} min`
      : `il y a ${Math.floor(m / 60)} h ${m % 60 ? String(m % 60).padStart(2, "0") : ""}`.trim();
};

/* Utilisateurs actuellement connectés (actualisé toutes les 20 s) ; l’administrateur peut fermer une session */
export default function AdminSessions() {
  const spaces = useSpacesAdmin();
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    sessionsOuvertes()
      .then((l) => {
        setList(l);
        setErr("");
      })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [load]);

  const label = (s) =>
    s.espace
      ? spaces.find((x) => x.slug === s.espace)?.label || s.espace
      : s.role === "directeur"
        ? "Direction"
        : "Administration";

  const kick = async (s) => {
    setMsg("");
    try {
      await revoquerSession(s.id);
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <section aria-label="Utilisateurs connectés">
      <div className="adm-bar">
        <h1>Utilisateurs connectés</h1>
        <button type="button" className="adm-btn" onClick={load}>Actualiser</button>
      </div>
      {msg && <p className="adm-msg" role="alert">{msg}</p>}
      {err ? (
        <ErrorState message={err} onRetry={load} />
      ) : (
        <div className="adm-card" aria-busy={!list}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Utilisateur</th>
                <th>Rôle</th>
                <th>Espace</th>
                <th>Connecté depuis</th>
                <th>Dernière activité</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {!list ? (
                <SkeletonRows widths={[140, 80, 110, 70, 90, 110]} rows={4} />
              ) : (
                list.map((s, i) => (
                  <tr key={s.id} style={{ "--i": Math.min(i, 12) }}>
                    <td>
                      <span className="adm-dot" aria-hidden="true"></span>
                      <b>{s.nom}</b>
                    </td>
                    <td>{ROLES[s.role] || s.role}</td>
                    <td><span className="adm-chip">{label(s)}</span></td>
                    <td>{s.debut?.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</td>
                    <td>{ago(s.activite)}</td>
                    <td className="adm-act">
                      <button type="button" className="adm-btn" onClick={() => kick(s)}>
                        Déconnecter
                      </button>
                    </td>
                  </tr>
                ))
              )}
              {list && !list.length && (
                <tr>
                  <td colSpan="6" className="adm-empty">Personne n’est connecté.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
