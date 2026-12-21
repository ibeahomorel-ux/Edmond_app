import { useEffect, useRef, useState } from "react";
import { connecterAdmin, deconnecter } from "../../services/api";
import { IcClock, IcEye, IcEyeOff, IcUser } from "../../icons";
import AdminUsers from "./AdminUsers";
import AdminSessions from "./AdminSessions";

function AdminLogin({ onSuccess }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(false);
  const form = useRef(null);
  const submit = async (event) => {
    event.preventDefault();
    if (!identifiant.trim() || !motDePasse) return setErreur("Saisissez votre identifiant et votre mot de passe.");
    setErreur(""); setChargement(true);
    try { onSuccess(await connecterAdmin(identifiant.trim(), motDePasse)); }
    catch (error) { setErreur(error.message); setChargement(false); }
  };
  return <section className="login" aria-label="Connexion administrateur"><div className="login-side"><form className="login-card" ref={form} onSubmit={submit} noValidate><h1>Administration</h1><p>Accès réservé à l’administrateur de l’établissement.</p><label>Identifiant<input autoFocus autoComplete="username" value={identifiant} onChange={(event) => setIdentifiant(event.target.value)} /></label><label>Mot de passe<span className="pw"><input type={visible ? "text" : "password"} autoComplete="current-password" value={motDePasse} onChange={(event) => setMotDePasse(event.target.value)} /><button type="button" className="pw-toggle" onClick={() => setVisible((value) => !value)} aria-label="Afficher ou masquer le mot de passe">{visible ? <IcEyeOff /> : <IcEye />}</button></span></label>{erreur && <p className="login-err" role="alert">{erreur}</p>}<button className="h-btn primary login-btn" disabled={chargement}>{chargement ? "Connexion…" : "Se connecter"}</button></form></div></section>;
}

export default function Admin() {
  const [admin, setAdmin] = useState(null);
  const [onglet, setOnglet] = useState("users");
  useEffect(() => { const handler = () => setAdmin(null); window.addEventListener("ep:unauthorized", handler); return () => window.removeEventListener("ep:unauthorized", handler); }, []);
  if (!admin) return <AdminLogin onSuccess={setAdmin} />;
  return <div className="adm"><header className="adm-top"><span className="brand">Espace<em>Pro</em></span><span className="adm-tag">Administration</span><nav className="adm-tabs"><button className={onglet === "users" ? "active" : ""} onClick={() => setOnglet("users")}><IcUser />Utilisateurs</button><button className={onglet === "sessions" ? "active" : ""} onClick={() => setOnglet("sessions")}><IcClock />Connectés</button></nav><span className="adm-who">{admin.nom}</span><button className="h-btn" onClick={async () => { await deconnecter(); setAdmin(null); }}>Déconnexion</button></header><main className="adm-main">{onglet === "users" ? <AdminUsers me={admin} /> : <AdminSessions />}</main></div>;
}
