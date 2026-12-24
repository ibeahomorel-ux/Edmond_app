export const REDUCED = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion:reduce)").matches;
export const fmt = (n) => n.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
export const sameDay = (a, b) => a.toDateString() === b.toDateString();
export const hm = (d) => d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export const dmy = (d) => d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });

/* Compteur animé (total facture, KPI) */
export function tween(el, to, suffix = "", bump = true) {
  const from = el._v ?? 0;
  el._v = to;
  cancelAnimationFrame(el._r);
  if (REDUCED || from === to) { el.textContent = fmt(to) + suffix; return; }
  const t0 = performance.now(), d = 550;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(Math.round(from + (to - from) * e)) + suffix;
    if (k < 1) el._r = requestAnimationFrame(step);
  };
  el._r = requestAnimationFrame(step);
  if (bump) {
    const box = el.parentElement;
    box.classList.remove("bump"); void box.offsetWidth; box.classList.add("bump");
  }
}

/* Ondulation au clic sur les boutons (installée une fois par App) */
export function installRipple() {
  const sel = ".tab,.nav-item,.side-toggle,.add,.print,.clear,.h-btn,.space,.pager button,.h-pager button,.d-seg button";
  const onDown = (e) => {
    if (REDUCED) return;
    const b = e.target.closest(sel);
    if (!b || b.disabled) return;
    b.classList.add("rip");
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
    const el = document.createElement("span");
    el.className = "ripple";
    el.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(el);
    el.addEventListener("animationend", () => el.remove());
  };
  document.addEventListener("pointerdown", onDown);
  return () => document.removeEventListener("pointerdown", onDown);
}

/* Variation en pourcentage : 12.4 → « +12,4% » */
export const pct = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + "%";
