import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { connecterAdmin, deconnecter, sessionCourante } from "../../services/admin/api";
import { IcActivity, IcBed, IcBox, IcEye, IcEyeOff, IcLogout, IcUsers } from "../../services/admin/icons";
import AdminUsers from "./AdminUsers";
import AdminSessions from "./AdminSessions";
import AdminRooms from "./AdminRooms";
import AdminProducts from "./AdminProducts";

function AdminLogin({ onSuccess }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [erreur, setErreur] = useState("");
  const [chargement, setChargement] = useState(false);
  const card = useRef(null);

  const shake = () => {
    const el = card.current;
    if (!el) return;
    el.classList.remove("adm-shake");
    void el.offsetWidth;
    el.classList.add("adm-shake");
    el.addEventListener("animationend", () => el.classList.remove("adm-shake"), { once: true });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!identifiant.trim() || !motDePasse) {
      setErreur("Saisissez votre identifiant et votre mot de passe.");
      shake();
      return;
    }
    setErreur("");
    setChargement(true);
    try {
      onSuccess(await connecterAdmin(identifiant.trim(), motDePasse));
    } catch (error) {
      setErreur(error.message);
      setChargement(false);
      shake();
    }
  };

  return (
    <section className="adm-login" aria-label="Connexion administrateur">
      <form className="adm-login-card" ref={card} onSubmit={submit} noValidate>
        <span className="adm-brand">Espace<em>Pro</em></span>
        <h1>Administration</h1>
        <p>Connectez-vous pour gérer les comptes, les accès aux espaces, les chambres et le catalogue.</p>
        <label>
          Identifiant
          <input
            autoFocus
            autoComplete="username"
            value={identifiant}
            onChange={(event) => setIdentifiant(event.target.value)}
          />
        </label>
        <label>
          Mot de passe
          <span className="adm-pw">
            <input
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              value={motDePasse}
              onChange={(event) => setMotDePasse(event.target.value)}
            />
            <button
              type="button"
              className="adm-pw-toggle"
              aria-pressed={visible}
              onClick={() => setVisible((value) => !value)}
              aria-label="Afficher ou masquer le mot de passe"
            >
              <IcEye className="adm-eye-on adm-i" aria-hidden="true" />
              <IcEyeOff className="adm-eye-off adm-i" aria-hidden="true" />
            </button>
          </span>
        </label>
        <p className="adm-login-err" role="alert">{erreur}</p>
        <button className={"adm-btn adm-primary adm-login-btn" + (chargement ? " adm-loading" : "")} disabled={chargement}>
          {chargement ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </section>
  );
}

const ONGLETS = [
  ["users", "Utilisateurs", IcUsers, "utilisateurs"],
  ["sessions", "Connectés", IcActivity, "connectes"],
  ["rooms", "Chambres", IcBed, "chambres"],
  ["products", "Produits", IcBox, "produits"],
];
const TAB_BY_SLUG = Object.fromEntries(ONGLETS.map(([key, , , slug]) => [slug, key]));

export default function Admin() {
  const navigate = useNavigate();
  const location = useLocation();
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(true);
  const [enter, setEnter] = useState(true);

  const subSlug = location.pathname.replace(/^\/admin\/?/, "").split("/")[0];
  const onglet = TAB_BY_SLUG[subSlug] || "users";

  useEffect(() => {
    document.title = "Administration | Espace Pro";
    let alive = true;
    sessionCourante()
      .then((u) => { if (alive && u) setAdmin(u); })
      .catch(() => { /* non authentifié */ })
      .finally(() => { if (alive) setChecking(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const handler = () => setAdmin(null);
    window.addEventListener("ep:unauthorized", handler);
    return () => window.removeEventListener("ep:unauthorized", handler);
  }, []);

  useEffect(() => {
    if (!admin) return;
    setEnter(true);
    const t = setTimeout(() => setEnter(false), 1200);
    return () => clearTimeout(t);
  }, [admin]);

  const logout = async () => {
    try { await deconnecter(); } finally {
      setAdmin(null);
      navigate("/admin", { replace: true });
    }
  };

  if (admin && !TAB_BY_SLUG[subSlug]) {
    return <Navigate to="/admin/utilisateurs" replace />;
  }

  return (
    <div className="ep-admin">
      {checking ? (
        <section className="adm-login" aria-label="Chargement">
          <div className="adm-login-card">
            <span className="adm-brand">Espace<em>Pro</em></span>
            <p>Vérification de la session…</p>
          </div>
        </section>
      ) : !admin ? (
        <AdminLogin onSuccess={setAdmin} />
      ) : (
        <div className={"adm" + (enter ? " adm-enter" : "")}>
          <header className="adm-top">
            <span className="adm-brand">Espace<em>Pro</em></span>
            <span className="adm-tag">Administration</span>
            <nav className="adm-tabs" aria-label="Sections d’administration">
              {ONGLETS.map(([key, label, Icon, slug]) => (
                <button
                  key={key}
                  type="button"
                  className={onglet === key ? "adm-active" : ""}
                  onClick={() => navigate(`/admin/${slug}`)}
                >
                  <Icon className="adm-i" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </nav>
            <span className="adm-who">{admin.nom}</span>
            <button type="button" className="adm-btn" onClick={logout}>
              <IcLogout className="adm-i" aria-hidden="true" />
              Déconnexion
            </button>
          </header>
          <main className="adm-main">
            {onglet === "users" && <AdminUsers me={admin} />}
            {onglet === "sessions" && <AdminSessions />}
            {onglet === "rooms" && <AdminRooms />}
            {onglet === "products" && <AdminProducts />}
          </main>
        </div>
      )}
    </div>
  );
}
