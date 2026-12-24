import { useEffect, useRef, useState } from "react";

/* Fenêtre de saisie générique (catégories, chambres, produits).
   fields = [{ k, label, type: "text" | "number" | "select" | "checks", options: [{v,l}], ph }]  — onSave(valeurs) renvoie une promesse ; l'erreur du serveur s'affiche dans la fenêtre. */
export default function CrudDialog({ title, fields, initial, note, submitLabel = "Enregistrer", onSave, onClose }) {
  const dlg = useRef(null), [v, setV] = useState(initial), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { dlg.current.showModal(); }, []);
  const set = (k, x) => { setV((o) => ({ ...o, [k]: x })); setErr(""); };
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await onSave(v); dlg.current.close(); } catch (ex) { setBusy(false); setErr(ex.message); }
  };
  return (
    <dialog className="adm-dlg" ref={dlg} aria-labelledby="cd-title" onClose={onClose} onClick={(e) => { if (e.target === dlg.current) dlg.current.close(); }}>
      <form onSubmit={submit} noValidate>
        <h2 id="cd-title">{title}</h2>
        {fields.map((f) => f.type === "select" ? (
          <label key={f.k}>{f.label}<select value={v[f.k] ?? ""} onChange={(e) => set(f.k, +e.target.value)}>{f.options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></label>
        ) : f.type === "checks" ? (
          <fieldset key={f.k}><legend>{f.label}</legend>
            <div className="adm-checks">{f.options.map((o) => (
              <label key={o.v} className="adm-check"><input type="checkbox" checked={(v[f.k] || []).includes(o.v)} onChange={() => set(f.k, (v[f.k] || []).includes(o.v) ? v[f.k].filter((x) => x !== o.v) : [...(v[f.k] || []), o.v])} />{o.l}</label>))}</div></fieldset>
        ) : (
          <label key={f.k}>{f.label}<input type={f.type} min={f.type === "number" ? 0 : undefined} step={f.type === "number" ? 100 : undefined} placeholder={f.ph} value={v[f.k] ?? ""} autoFocus={f === fields[0]}
            onChange={(e) => set(f.k, f.type === "number" ? (e.target.value === "" ? "" : +e.target.value) : e.target.value)} /></label>
        ))}
        {note && <p className="adm-note">{note}</p>}
        <p className="adm-dlg-err" role="alert">{err}</p>
        <div className="adm-dlg-actions">
          <button type="button" className="adm-btn" onClick={() => dlg.current.close()}>Annuler</button>
          <button type="submit" className="adm-btn adm-primary" disabled={busy}>{submitLabel}</button>
        </div>
      </form>
    </dialog>
  );
}
