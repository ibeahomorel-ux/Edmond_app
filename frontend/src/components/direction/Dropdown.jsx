import { useEffect, useRef, useState } from "react";
import { IcDown, IcCheck } from "../../icons";

/* Menu de sélection : un bouton qui ouvre une liste de choix (clavier : ↑ ↓ Entrée Échap ; se ferme au clic extérieur). */
export default function Dropdown({ label, value, options, onChange, icon: Icon }) {
  const [open, setOpen] = useState(false), [act, setAct] = useState(0);
  const root = useRef(null), btn = useRef(null);
  const cur = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);

  const openMenu = () => { setAct(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const pick = (v) => { setOpen(false); btn.current?.focus(); if (v !== value) onChange(v); };
  const key = (e) => {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); } return; }
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAct((i) => (i + 1) % options.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAct((i) => (i - 1 + options.length) % options.length); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(options[act].value); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div className="dr-dd" ref={root} onKeyDown={key}>
      <button type="button" ref={btn} className={"dr-dd-btn" + (open ? " open" : "")} aria-haspopup="listbox" aria-expanded={open} aria-label={label + " : " + cur.label} onClick={() => (open ? setOpen(false) : openMenu())}>
        {Icon && <Icon aria-hidden="true" />}<span className="dr-dd-val">{cur.label}</span><IcDown className="dr-dd-chev" aria-hidden="true" />
      </button>
      {open && (
        <ul className="dr-dd-menu" role="listbox" aria-label={label}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value} className={(o.value === value ? "sel " : "") + (i === act ? "act" : "")} onPointerEnter={() => setAct(i)} onClick={() => pick(o.value)}>
              <span>{o.label}</span>{o.value === value && <IcCheck aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
