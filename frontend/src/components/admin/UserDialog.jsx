import { useEffect, useRef, useState } from "react";
import { creerUtilisateur, modifierUtilisateur } from "../../services/admin/api";
import { ROLES } from "../../services/admin/mappers";

const IDENTIFIANT_RE = /^[a-z0-9._-]{3,30}$/;

/* Création / modification d’un utilisateur : rôle, accès aux espaces, droit d’annuler les factures. */
export default function UserDialog({ user, spaces, onClose, onDone }) {
  const isNew = !user.id;
  const dlg = useRef(null);
  const [f, setF] = useState({
    nom: "",
    identifiant: "",
    role: "caissier",
    espaces: [],
    annulation: false,
    actif: true,
    mdp: "",
    ...user,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dlg.current?.showModal();
  }, []);

  const isOp = f.role === "caissier" || f.role === "gerant";
  const isDir = f.role === "directeur";
  const dirSpaces = spaces.filter((s) => s.type === "direction" || s.slug === "direction");
  const opSpaces = spaces.filter((s) => s.type !== "direction" && s.slug !== "direction");
  const dirSlugs = dirSpaces.map((s) => s.slug);

  const set = (k, v) => {
    setF((x) => {
      if (k === "role") {
        if (v === "directeur") {
          const defaultDir = dirSlugs.length ? dirSlugs : ["direction"];
          const next = defaultDir.some((ds) => x.espaces.includes(ds))
            ? x.espaces
            : [...defaultDir, ...x.espaces.filter((s) => !defaultDir.includes(s))];
          return { ...x, role: v, espaces: next, annulation: false };
        }
        return { ...x, role: v, espaces: x.espaces.filter((s) => !dirSlugs.includes(s) && s !== "direction") };
      }
      return { ...x, [k]: v };
    });
    setErr("");
  };
  const toggleSpace = (s) =>
    set("espaces", f.espaces.includes(s) ? f.espaces.filter((x) => x !== s) : [...f.espaces, s]);
  const availableSpaces = isDir
    ? (dirSpaces.length
        ? [...dirSpaces, ...opSpaces]
        : [{ slug: "direction", label: "Direction" }, ...opSpaces])
    : opSpaces;

  const submit = async (e) => {
    e.preventDefault();
    const nom = f.nom.trim();
    const identifiant = f.identifiant.trim().toLowerCase();
    if (!nom) return setErr("Le nom complet est obligatoire.");
    if (isNew && !IDENTIFIANT_RE.test(identifiant)) {
      return setErr("Identifiant invalide : 3 à 30 caractères (minuscules, chiffres, . _ -).");
    }
    if (isNew && f.mdp.length < 10) {
      return setErr("Le mot de passe initial doit contenir au moins 10 caractères.");
    }
    if (!isNew && f.mdp && f.mdp.length < 10) {
      return setErr("Le nouveau mot de passe doit contenir au moins 10 caractères.");
    }
    if (isOp && !f.espaces.length) {
      return setErr("Choisissez au moins un espace pour cet utilisateur.");
    }
    if (isDir && !f.espaces.includes("direction")) {
      return setErr("Cochez l’espace Direction pour un compte Directeur.");
    }

    setBusy(true);
    try {
      const selectedSpaces = isDir
        ? f.espaces
        : isOp
          ? f.espaces.filter((s) => s !== "direction")
          : [];
      const payload = isNew
        ? {
            nom,
            identifiant,
            role: f.role,
            espaces: selectedSpaces,
            annulation: f.role === "gerant" || f.role === "admin" || (f.role === "caissier" && !!f.annulation),
            actif: f.actif !== false,
            mdp: f.mdp,
          }
        : {
            nom,
            role: f.role,
            espaces: selectedSpaces,
            annulation: f.role === "gerant" || f.role === "admin" || (f.role === "caissier" && !!f.annulation),
            actif: f.actif !== false,
            ...(f.mdp ? { mdp: f.mdp } : {}),
          };
      await (isNew ? creerUtilisateur(payload) : modifierUtilisateur(user.id, payload));
      onDone();
    } catch (ex) {
      setBusy(false);
      setErr(ex.message);
    }
  };

  return (
    <dialog
      className="adm-dlg"
      ref={dlg}
      aria-labelledby="ud-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dlg.current) dlg.current.close();
      }}
    >
      <form onSubmit={submit} noValidate>
        <h2 id="ud-title">{isNew ? "Ajouter un utilisateur" : "Modifier l’utilisateur"}</h2>
        <label>
          Nom complet
          <input value={f.nom} maxLength="60" onChange={(e) => set("nom", e.target.value)} autoFocus />
        </label>
        <label>
          Identifiant
          <input
            value={f.identifiant}
            maxLength="30"
            autoComplete="off"
            disabled={!isNew}
            onChange={(e) => set("identifiant", e.target.value.toLowerCase())}
            placeholder="ex. marie"
          />
        </label>
        <label>
          {isNew ? "Mot de passe initial" : "Nouveau mot de passe (facultatif)"}
          <input
            type="password"
            autoComplete="new-password"
            value={f.mdp}
            onChange={(e) => set("mdp", e.target.value)}
            placeholder="10 caractères minimum"
          />
        </label>
        <label>
          Rôle
          <select value={f.role} onChange={(e) => set("role", e.target.value)}>
            {Object.entries(ROLES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        {isOp || isDir ? (
          <>
            <fieldset>
              <legend>Accès aux interfaces</legend>
              <div className="adm-checks">
                {availableSpaces.map((s) => (
                  <label key={s.slug} className="adm-check">
                    <input
                      type="checkbox"
                      checked={f.espaces.includes(s.slug)}
                      onChange={() => toggleSpace(s.slug)}
                    />
                    {s.label}
                  </label>
                ))}
              </div>
            </fieldset>
            {f.role === "caissier" ? (
              <>
                <label className="adm-check">
                  <input
                    type="checkbox"
                    checked={!!f.annulation}
                    onChange={(e) => set("annulation", e.target.checked)}
                  />
                  Autoriser l’annulation des factures
                </label>
                <p className="adm-note">Une annulation exige toujours un motif et est tracée.</p>
              </>
            ) : f.role === "gerant" ? (
              <p className="adm-note">Le gérant accède au tableau de bord et peut annuler les factures de ses espaces.</p>
            ) : (
              <p className="adm-note">Le directeur accède à l’espace Direction en lecture seule pour suivre les statistiques globales de l’établissement.</p>
            )}
          </>
        ) : (
          <p className="adm-note">L’administrateur gère les utilisateurs, les sessions, les chambres et les produits.</p>
        )}
        <p className="adm-dlg-err" role="alert">{err}</p>
        <div className="adm-dlg-actions">
          <button type="button" className="adm-btn" onClick={() => dlg.current.close()}>Annuler</button>
          <button type="submit" className={"adm-btn adm-primary" + (busy ? " adm-loading" : "")} disabled={busy}>
            {isNew ? "Créer le compte" : "Enregistrer"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
