import { useEffect, useRef, useState } from "react";
import { creerUtilisateur, modifierUtilisateur } from "../../services/adminApi";
import { ROLES } from "../../services/adminMappers";

/* Création / modification d’un utilisateur : rôle, accès aux espaces, droit d’annuler les factures.
   Aucune facture n’est jamais supprimée : « annuler » n’est possible que sur une facture non payée, avec un motif (tracé). */
export default function UserDialog({ user, spaces, onClose, onDone }) {
  const isNew = !user.id, dlg = useRef(null);
  const [f, setF] = useState({ nom: "", identifiant: "", role: "commercial", espaces: [], annulation: false, actif: true, mdp: "", ...user });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { dlg.current.showModal(); }, []);
  const op = f.role === "receptionniste" || f.role === "commercial";
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErr(""); };
  const toggleSpace = (s) => set("espaces", f.espaces.includes(s) ? f.espaces.filter((x) => x !== s) : [...f.espaces, s]);

  const submit = async (e) => {
    e.preventDefault();
    if (isNew && f.mdp.length < 10) { setErr("Le mot de passe initial doit contenir au moins 10 caractères."); return; }
    setBusy(true);
    try { await (isNew ? creerUtilisateur(f) : modifierUtilisateur(user.id, f)); onDone(); }
    catch (ex) { setBusy(false); setErr(ex.message); }
  };
  return (
    <dialog className="adm-dlg" ref={dlg} aria-labelledby="ud-title" onClose={onClose} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}>
      <form onSubmit={submit} noValidate>
        <h2 id="ud-title">{isNew ? "Ajouter un utilisateur" : "Modifier l’utilisateur"}</h2>
        <label>Nom complet<input value={f.nom} maxLength="80" onChange={(e) => set("nom", e.target.value)} autoFocus /></label>
        <label>Identifiant<input value={f.identifiant} maxLength="30" autoComplete="off" disabled={!isNew} onChange={(e) => set("identifiant", e.target.value.toLowerCase())} placeholder="ex. marie" /></label>
        <label>{isNew ? "Mot de passe initial" : "Nouveau mot de passe (facultatif)"}<input type="password" autoComplete="new-password" value={f.mdp} onChange={(e) => set("mdp", e.target.value)} placeholder="10 caractères minimum" /></label>
        <label>Rôle
          <select value={f.role} onChange={(e) => set("role", e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        {op ? (
          <>
            <fieldset><legend>Accès aux interfaces</legend>
              <div className="adm-checks">{spaces.map((s) => <label key={s.slug} className="adm-check"><input type="checkbox" checked={f.espaces.includes(s.slug)} onChange={() => toggleSpace(s.slug)} />{s.label}</label>)}</div>
            </fieldset>
            <label className="adm-check"><input type="checkbox" checked={f.annulation} onChange={(e) => set("annulation", e.target.checked)} />Autoriser l’annulation des factures non payées</label>
            <p className="adm-note">Les factures ne sont jamais supprimées : une annulation exige un motif et reste dans l’historique. Une facture payée ne peut plus être annulée.</p>
          </>
        ) : <p className="adm-note">{f.role === "directeur" ? "Le directeur consulte le tableau de bord de tous les espaces, en lecture seule." : "L’administrateur accède uniquement à cette page d’administration."}</p>}
        <p className="adm-dlg-err" role="alert">{err}</p>
        <div className="adm-dlg-actions">
          <button type="button" className="adm-btn" onClick={() => dlg.current.close()}>Annuler</button>
          <button type="submit" className="adm-btn adm-primary" disabled={busy}>{isNew ? "Créer le compte" : "Enregistrer"}</button>
        </div>
      </form>
    </dialog>
  );
}
