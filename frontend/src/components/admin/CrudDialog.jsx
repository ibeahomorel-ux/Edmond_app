import { useEffect, useRef, useState } from "react";

/* Fenêtre de saisie générique (catégories, chambres, produits) avec validation côté client. */
export default function CrudDialog({ title, fields, initial, note, submitLabel = "Enregistrer", onSave, onClose }) {
  const dlg = useRef(null);
  const [v, setV] = useState(initial);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dlg.current?.showModal();
  }, []);

  const set = (k, x) => {
    setV((o) => ({ ...o, [k]: x }));
    setErr("");
  };

  const validate = () => {
    for (const f of fields) {
      const val = v[f.k];
      if (f.type === "text" && f.required && !String(val || "").trim()) {
        return `${f.label} est obligatoire.`;
      }
      if (f.type === "number") {
        if (f.required && (val === "" || val == null)) return `${f.label} est obligatoire.`;
        if (val !== "" && val != null) {
          const num = Number(val);
          if (!Number.isInteger(num) || num < (f.min ?? 0)) {
            return `${f.label} : indiquez un nombre entier supérieur ou égal à ${f.min ?? 0}.`;
          }
        }
      }
      if (f.type === "select" && f.required && !val) {
        return `${f.label} est obligatoire.`;
      }
      if (f.type === "checks" && f.required && (!Array.isArray(val) || !val.length)) {
        return `${f.label} : sélectionnez au moins une option.`;
      }
    }
    return "";
  };

  const submit = async (e) => {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setErr(validationErr);
      return;
    }
    setBusy(true);
    try {
      const cleaned = { ...v };
      for (const f of fields) {
        if (f.type === "text" && typeof cleaned[f.k] === "string") cleaned[f.k] = cleaned[f.k].trim();
        if (f.type === "number" && cleaned[f.k] !== "" && cleaned[f.k] != null) cleaned[f.k] = Number(cleaned[f.k]);
      }
      await onSave(cleaned);
      dlg.current?.close();
    } catch (ex) {
      setBusy(false);
      setErr(ex.message);
    }
  };

  return (
    <dialog
      className="adm-dlg"
      ref={dlg}
      aria-labelledby="cd-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dlg.current) dlg.current.close();
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="cd-title">{title}</h2>
        {fields.map((f) =>
          f.type === "select" ? (
            <label key={f.k}>
              {f.label}
              <select value={v[f.k] ?? ""} onChange={(e) => set(f.k, +e.target.value)}>
                {f.options.map((o) => (
                  <option key={o.v} value={o.v}>{o.l}</option>
                ))}
              </select>
            </label>
          ) : f.type === "checks" ? (
            <fieldset key={f.k}>
              <legend>{f.label}</legend>
              <div className="adm-checks">
                {f.options.map((o) => (
                  <label key={o.v} className="adm-check">
                    <input
                      type="checkbox"
                      checked={(v[f.k] || []).includes(o.v)}
                      onChange={() =>
                        set(
                          f.k,
                          (v[f.k] || []).includes(o.v)
                            ? v[f.k].filter((x) => x !== o.v)
                            : [...(v[f.k] || []), o.v]
                        )
                      }
                    />
                    {o.l}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <label key={f.k}>
              {f.label}
              <input
                type={f.type}
                min={f.type === "number" ? (f.min ?? 0) : undefined}
                step={f.type === "number" ? 100 : undefined}
                placeholder={f.ph}
                value={v[f.k] ?? ""}
                autoFocus={f === fields[0]}
                onChange={(e) =>
                  set(
                    f.k,
                    f.type === "number" ? (e.target.value === "" ? "" : +e.target.value) : e.target.value
                  )
                }
              />
            </label>
          )
        )}
        {note && <p className="adm-note">{note}</p>}
        <p className="adm-dlg-err" role="alert">{err}</p>
        <div className="adm-dlg-actions">
          <button type="button" className="adm-btn" onClick={() => dlg.current.close()}>Annuler</button>
          <button type="submit" className={"adm-btn adm-primary" + (busy ? " adm-loading" : "")} disabled={busy}>
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
