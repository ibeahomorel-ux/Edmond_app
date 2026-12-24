import { useEffect, useRef, useState } from "react";
import { connecterAdmin, deconnecter } from "../../services/adminApi";
import { IcEye, IcEyeOff, IcLogout, IcUsers, IcActivity, IcBed, IcBox } from "../../icons";
import AdminUsers from "./AdminUsers";
import AdminSessions from "./AdminSessions";
import AdminRooms from "./AdminRooms";
import AdminProducts from "./AdminProducts";

/* Page cachée d’administration (adresse /admin) : non référencée, aucun lien depuis l’application.
   La vraie protection est côté serveur : toutes les routes /admin-api/ exigent un compte au rôle « admin ». */
function AdminLogin({ onSuccess }) {
  const [id, setId] = useState(""), [pw, setPw] = useState(""), [show, setShow] = useState(false);
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const form = useRef(null);
  const shake = () => { const f = form.current; f.classList.remove("adm-shake"); void f.offsetWidth; f.classList.add("adm-shake"); f.addEventListener("animationend", () => f.classList.remove("adm-shake"), { once: true }); };
  const submit = async (e) => {
    e.preventDefault();
    if (!id.trim() || !pw) { setErr("Saisissez votre identifiant et votre mot de passe."); shake(); return; }
    setErr(""); setBusy(true);
    try { onSuccess(await connecterAdmin(id.trim(), pw)); } catch (ex) { setBusy(false); setErr(ex.message); shake(); }
  };
  return (
    <section className="adm-login" aria-label="Connexion administrateur">
      <div>
        <form className="adm-login-card" ref={form} onSubmit={submit} aria-labelledby="adm-title" noValidate>
          <h1 id="adm-title">Administration</h1>
          <p>Accès réservé à l’administrateur de l’établissement.</p>
          <label>Identifiant<input type="text" autoComplete="username" autoFocus value={id} onChange={(e) => setId(e.target.value)} /></label>
          <label>Mot de passe<span className="adm-pw"><input type={show ? "text" : "password"} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="button" className="adm-pw-toggle" aria-pressed={show} aria-label={show ? "Masquer le mot de passe" : "Afficher le mot de passe"} onClick={() => setShow((s) => !s)}><IcEye className="adm-eye-on" aria-hidden="true" /><IcEyeOff className="adm-eye-off" aria-hidden="true" /></button></span></label>
          <p className="adm-login-err" role="alert">{err}</p>
          <button className={"adm-btn adm-primary adm-login-btn" + (busy ? " adm-loading" : "")} type="submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
        </form>
      </div>
    </section>
  );
}

export default function Admin() {
  const [admin, setAdmin] = useState(null), [tab, setTab] = useState("users");
  useEffect(() => {
    const prev = document.title, meta = document.createElement("meta");
    document.title = "Administration | Espace Pro"; meta.name = "robots"; meta.content = "noindex, nofollow"; document.head.appendChild(meta);
    document.querySelectorAll('meta[name="robots"]').forEach((m) => { if (m !== meta) m.dataset.prev = m.content, m.content = "noindex, nofollow"; });
    return () => { document.title = prev; meta.remove(); document.querySelectorAll("meta[data-prev]").forEach((m) => { m.content = m.dataset.prev; delete m.dataset.prev; }); };
  }, []);
  useEffect(() => {
    const h = () => setAdmin(null);   // session expirée
    window.addEventListener("ep:unauthorized", h); return () => window.removeEventListener("ep:unauthorized", h);
  }, []);
  const logout = async () => { try { await deconnecter(); } catch { /* session locale fermée dans tous les cas */ } setAdmin(null); };

  return <div className="ep-admin">{admin ? <Panel admin={admin} tab={tab} setTab={setTab} logout={logout} /> : <AdminLogin onSuccess={setAdmin} />}</div>;
}

function Panel({ admin, tab, setTab, logout }) {
  return (
    <div className="adm adm-enter">
      <header className="adm-top">
        <span className="adm-brand">Espace<em>Pro</em></span>
        <span className="adm-tag">Administration</span>
        <nav className="adm-tabs" aria-label="Sections">
          <button className={tab === "users" ? "adm-active" : ""} onClick={() => setTab("users")}><IcUsers aria-hidden="true" />Utilisateurs</button>
          <button className={tab === "sessions" ? "adm-active" : ""} onClick={() => setTab("sessions")}><IcActivity aria-hidden="true" />Connectés</button>
          <button className={tab === "rooms" ? "adm-active" : ""} onClick={() => setTab("rooms")}><IcBed aria-hidden="true" />Chambres</button>
          <button className={tab === "products" ? "adm-active" : ""} onClick={() => setTab("products")}><IcBox aria-hidden="true" />Produits</button>
        </nav>
        <span className="adm-who">{admin.nom}</span>
        <button className="adm-btn" onClick={logout}><IcLogout aria-hidden="true" />Déconnexion</button>
      </header>
      <main className="adm-main">
        {tab === "users" ? <AdminUsers me={admin} /> : tab === "sessions" ? <AdminSessions /> : tab === "rooms" ? <AdminRooms /> : <AdminProducts />}
      </main>
    </div>
  );
}
