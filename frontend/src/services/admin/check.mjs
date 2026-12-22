#!/usr/bin/env node
/* Vérifie qu'un dossier « admin » est complet et autonome après une copie / intégration.
   Usage (depuis la racine du projet) :   node src/admin/check.mjs        (ou : node chemin/vers/admin/check.mjs) */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(dir).filter((f) => /\.(jsx?|css)$/.test(f));
const errors = [], ok = [];
const must = ["index.jsx", "admin.css", "Admin.jsx", "api.js", "transport.js", "demo.js", "errors.js", "mappers.js", "icons.js", "useFlash.js", "useSpaces.js",
  "AdminUsers.jsx", "AdminSessions.jsx", "AdminRooms.jsx", "AdminProducts.jsx", "UserDialog.jsx", "CrudDialog.jsx", "SkeletonRows.jsx", "ErrorState.jsx"];
for (const f of must) existsSync(join(dir, f)) ? ok.push(f) : errors.push(`Fichier manquant : ${f}`);

const css = existsSync(join(dir, "admin.css")) ? readFileSync(join(dir, "admin.css"), "utf8") : "";
for (const f of files.filter((x) => /\.jsx?$/.test(x))) {
  const src = readFileSync(join(dir, f), "utf8");
  for (const m of src.matchAll(/from\s+"(\.[^"]+)"|import\s+"(\.[^"]+)"/g)) {
    const rel = m[1] || m[2];
    if (rel.startsWith("../")) errors.push(`${f} importe hors du dossier admin : ${rel} (le module doit rester autonome)`);
    else if (!["", ".js", ".jsx", ".css"].some((e) => existsSync(resolve(dir, rel + e)))) errors.push(`${f} : import introuvable ${rel}`);
  }
}
if (!/import\s+"\.\/admin\.css"/.test(existsSync(join(dir, "index.jsx")) ? readFileSync(join(dir, "index.jsx"), "utf8") : "")) errors.push('index.jsx doit contenir : import "./admin.css"');
// chaque animation utilisée doit être définie dans admin.css
for (const m of new Set([...css.matchAll(/animation(?:-name)?:\s*(adm-[\w-]+)/g)].map((x) => x[1]))) if (!css.includes(`@keyframes ${m}`)) errors.push(`Animation ${m} utilisée mais @keyframes absent d'admin.css`);
for (const k of ["adm-fadeIn", "adm-viewIn", "adm-cardIn", "adm-rowSlide", "adm-slideD", "adm-pop", "adm-hl", "adm-shake", "adm-skel", "adm-spin", "adm-live", "adm-drift"]) if (!css.includes(`@keyframes ${k}`)) errors.push(`@keyframes ${k} manquant dans admin.css`);
// chaque classe adm-* utilisée dans les composants doit exister dans admin.css
const used = new Set();
for (const f of files.filter((x) => x.endsWith(".jsx"))) for (const m of readFileSync(join(dir, f), "utf8").matchAll(/adm-[a-z][\w-]*/g)) used.add(m[0]);
for (const c of used) if (!css.includes("." + c) && !/^adm-(title)$/.test(c)) errors.push(`Classe .${c} utilisée dans un composant mais absente d'admin.css`);
if (!css.includes(".ep-admin")) errors.push("admin.css : racine .ep-admin absente");
console.log(errors.length ? "✘ " + errors.length + " problème(s) :\n - " + errors.join("\n - ") : `✔ Module admin complet (${ok.length} fichiers, ${used.size} classes, animations présentes).`);
process.exit(errors.length ? 1 : 0);
