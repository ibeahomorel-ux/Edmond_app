import { useEffect, useRef, useState } from "react";
import { fmt } from "../utils";

const REASONS = ["Erreur sur le prix", "Erreur de produit", "Erreur de quantité", "Demande du client"];

/* Fenêtre « Annuler la facture » : la raison est obligatoire */
export default function CancelDialog({ f, onClose, onConfirm }) {
  const dlg = useRef(null), inp = useRef(null);
  const [reason, setReason] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { dlg.current.showModal(); inp.current.focus(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    const r = reason.trim();
    if (!r) { setErr("Indiquez la raison de l’annulation."); inp.current.focus(); return; }
    setBusy(true);
    try { await onConfirm(r); } catch (ex) { setBusy(false); setErr(ex.message); }
  };
  return (
    <dialog className="dlg" id="cancel-dlg" ref={dlg} aria-labelledby="cancel-title" onClose={onClose} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}>
      <form id="cancel-form" onSubmit={submit} noValidate>
        <h2 id="cancel-title">Annuler la facture</h2>
        <p className="dlg-sub" id="cancel-sub">#{f.numero} · {fmt(f.total)} FCFA</p>
        <label htmlFor="cancel-reason">Raison de l’annulation</label>
        <input id="cancel-reason" ref={inp} type="text" maxLength="120" placeholder="Ex. : erreur sur le prix" autoComplete="off" value={reason} onChange={(e) => { setReason(e.target.value); setErr(""); }} />
        <div className="rs-list" id="cancel-chips" aria-label="Raisons fréquentes">
          {REASONS.map((r) => <button type="button" className="rs" key={r} onClick={() => { setReason(r); setErr(""); inp.current.focus(); }}>{r}</button>)}
        </div>
        <p className="dlg-err" id="cancel-err" role="alert">{err}</p>
        <div className="dlg-actions">
          <button type="button" className="h-btn" id="cancel-back" onClick={() => dlg.current.close()}>Retour</button>
          <button type="submit" className="h-btn primary" disabled={busy}>Valider l’annulation</button>
        </div>
      </form>
    </dialog>
  );
}
