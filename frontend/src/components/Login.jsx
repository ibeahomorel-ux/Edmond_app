import { IcEye, IcEyeOff, IcArrowLeft } from "../icons";
import { useEffect, useRef, useState } from "react";
import { connecter } from "../services/api";

/* Page de connexion d’un espace */
export default function Login({ space, onBack, onSuccess }) {
  const c = space;
  const [id, setId] = useState(""), [pw, setPw] = useState(""), [show, setShow] = useState(false);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const form = useRef(null), idRef = useRef(null), pwRef = useRef(null);
  useEffect(() => { idRef.current?.focus(); }, []);

  const shake = () => {
    const f = form.current; f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake");
    f.addEventListener("animationend", () => f.classList.remove("shake"), { once: true });
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!id.trim() || !pw) { setErr("Saisissez votre identifiant et votre mot de passe."); shake(); return; }
    setErr(""); setBusy(true);
    try { const user = await connecter(space.slug, id, pw); onSuccess(user); }
    catch (ex) { setBusy(false); setErr(ex.message); shake(); }
  };
  const toggle = () => {
    setShow((s) => !s);
    requestAnimationFrame(() => { const i = pwRef.current; i.focus(); const n = i.value.length; i.setSelectionRange(n, n); });
  };
  const t = show ? "Masquer le mot de passe" : "Afficher le mot de passe";

  const description = space.slug === "direction"
    ? "Accédez au tableau de bord global en lecture seule pour suivre les performances de l’établissement."
    : space.rooms
      ? "Identifiez-vous pour enregistrer les séjours, éditer les factures et suivre les réservations."
      : "Identifiez-vous pour saisir les commandes, imprimer les tickets et suivre les ventes du jour.";
  return (
    <section className="login" id="view-login" aria-label="Connexion">
      <div className="login-side">
        <form className="login-card" id="login-form" ref={form} onSubmit={submit} aria-labelledby="login-title" noValidate>
          <button type="button" className="login-back" id="login-back" onClick={onBack}><IcArrowLeft aria-hidden="true" />Retour aux espaces</button>
          <h1 id="login-title">Connexion · {c.label}</h1>
          <p>{description}</p>
          <label>Identifiant<input id="login-id" ref={idRef} type="text" autoComplete="username" placeholder="Votre identifiant" value={id} onChange={(e) => setId(e.target.value)} /></label>
          <label>Mot de passe<span className="pw"><input id="login-pw" ref={pwRef} type={show ? "text" : "password"} autoComplete="current-password" placeholder="Votre mot de passe" value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="pw-toggle" id="pw-toggle" aria-pressed={show} aria-label={t} title={t} onClick={toggle}><IcEye className="on" aria-hidden="true" /><IcEyeOff className="off" aria-hidden="true" /></button></span></label>
          <p className="login-err" id="login-err" role="alert">{err}</p>
          <button className={"h-btn primary login-btn" + (busy ? " loading" : "")} type="submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
          <p className="login-help">Mot de passe ou identifiant oublié ? Contactez l’administrateur de l’établissement.</p>
        </form>
      </div>
    </section>
  );
}
