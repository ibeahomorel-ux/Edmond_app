import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { etablissement, espaces, creerFacture, deconnecter, sessionActive } from "./services/api";
import { BootContext, useHotel } from "./context";
import Home from "./components/Home";
import Login from "./components/Login";
import { Sidebar, Topbar } from "./components/Shell";
import Facturation from "./components/Facturation";
import Dashboard from "./components/Dashboard";
import Historique from "./components/Historique";
import InvoiceView from "./components/InvoiceView";
import ErrorState from "./components/ErrorState";
import Admin from "./components/admin/Admin";
import Direction from "./components/direction/Direction";
import { draftReceiptData } from "./components/Receipt";

const DIRECTION = { slug: "direction", label: "Direction", short: "Direction" };   // « espace » de connexion du directeur (pas une caisse)
const VIEW_SLUGS = { fact: "facturation", dash: "tableau-de-bord", hist: "historique" };
const SLUG_TO_VIEW = { facturation: "fact", "tableau-de-bord": "dash", historique: "hist" };

/* Titres et descriptions SEO de chaque page (mis à jour à chaque changement de page) */
function seoFor(hotel, screen, view, label) {
  const h = hotel.nom;
  if (screen === "home") return [`${h} – Caisse, facturation et direction | ${hotel.ville}`, `Pilotez les encaissements, les réservations et la direction de ${h} à ${hotel.ville} depuis une seule plateforme.`];
  if (screen === "login") return [`Connexion ${label} | ${h}`, `Connectez-vous à l’espace ${label} de ${h} pour accéder à la caisse, au tableau de bord et à l’historique des factures.`];
  return {
    fact: [`Facturation – ${label} | ${h}`, `Caisse de l’espace ${label} : ajoutez les articles, ajustez les quantités et imprimez la facture.`],
    dash: [`Tableau de bord – ${label} | ${h}`, `Suivez le chiffre d’affaires, les produits les plus vendus et la répartition des ventes de l’espace ${label}.`],
    hist: [`Historique des factures – ${label} | ${h}`, `Retrouvez les factures de l’espace ${label} par numéro ou par date et consultez le détail de chaque vente.`],
  }[view];
}
const setSeo = ([t, d]) => { document.title = t; document.querySelector('meta[name="description"]')?.setAttribute("content", d); };

/* Application connectée : barre latérale + 3 vues synchronisées avec l’URL + ticket de facture */
function Workspace({ space, user, onLogout }) {
  const hotel = useHotel();
  const navigate = useNavigate();
  const { viewSlug } = useParams();
  const canDashboard = user?.role === "gerant" || user?.role === "admin";
  const canCancel = canDashboard || !!user?.peutAnnuler;
  const view = SLUG_TO_VIEW[viewSlug] || "fact";

  const [cart, setCart] = useState({}), [client, setClient] = useState({ name: "", tel: "" });
  const [pendingInvoice, setPendingInvoice] = useState(null), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const noticeTimerRef = useRef(null);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem("edmond-side") === "1"; } catch { return false; } });
  const [enter, setEnter] = useState(true);

  const goView = useCallback((v) => {
    const slug = VIEW_SLUGS[v] || VIEW_SLUGS.fact;
    navigate(`/${space.slug}/${slug}`);
  }, [navigate, space.slug]);

  useEffect(() => { const t = setTimeout(() => setEnter(false), 1800); return () => clearTimeout(t); }, []);   // entrée animée
  useEffect(() => () => { if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current); }, []);
  useEffect(() => {
    if (!viewSlug || !SLUG_TO_VIEW[viewSlug]) {
      navigate(`/${space.slug}/facturation`, { replace: true });
      return;
    }
    if (view === "dash" && !canDashboard) {
      navigate(`/${space.slug}/facturation`, { replace: true });
    }
  }, [viewSlug, view, canDashboard, navigate, space.slug]);

  const toggle = () => setCollapsed((v) => { const n = !v; try { localStorage.setItem("edmond-side", n ? "1" : "0"); } catch { /* stockage indisponible */ } return n; });

  const showNotice = useCallback((kind, text) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNotice({ kind, text });
    noticeTimerRef.current = setTimeout(() => {
      noticeTimerRef.current = null;
      setNotice(null);
    }, 5500);
  }, []);

  const dismissNotice = useCallback(() => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    setNotice(null);
  }, []);

  useEffect(() => {
    if (pendingInvoice) {
      const no = pendingInvoice.receipt.no;
      document.title = (no ? "Facture " + no : "Aperçu de facture") + " | Espace Pro";
      return;
    }
    setSeo(seoFor(hotel, "app", view, space.label));
  }, [view, space.label, pendingInvoice, hotel]);
  useEffect(() => { document.body.classList.toggle("inv-open", !!pendingInvoice); return () => document.body.classList.remove("inv-open"); }, [pendingInvoice]);

  /* « Imprimer la facture » : ouvre la prévisualisation sans encore enregistrer en base.
     La facture n’est enregistrée qu’après clic sur « Imprimer » puis confirmation « Oui ». */
  const openInvoice = ({ rows, name, tel }) => {
    dismissNotice();
    setPendingInvoice({
      rows,
      name,
      tel,
      idempotencyKey: crypto.randomUUID(),
      receipt: draftReceiptData({ rows, name, tel }, space),
    });
  };

  /* Confirmation « Oui » après impression : enregistre en base puis redirige vers une facturation vide */
  const confirmPrinted = async () => {
    if (!pendingInvoice || busy) return;
    setBusy(true);
    try {
      const f = await creerFacture(
        space.slug,
        { nom: pendingInvoice.name, tel: pendingInvoice.tel, lignes: pendingInvoice.rows },
        pendingInvoice.idempotencyKey
      );
      setPendingInvoice(null);
      setCart({});
      setClient({ name: "", tel: "" });
      navigate(`/${space.slug}/facturation`);
      showNotice("ok", `Facture #${f.numero} enregistrée avec succès.`);
    } finally { setBusy(false); }
  };

  /* Confirmation « Non » après impression : n’enregistre rien et redirige vers la facturation (panier conservé) */
  const rejectPrinted = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    navigate(`/${space.slug}/facturation`);
    showNotice("warn", "Facture non enregistrée : l’impression n’a pas été confirmée.");
  }, [busy, showNotice, navigate, space.slug]);

  /* Retour avant impression : ferme la prévisualisation sans enregistrer, panier conservé */
  const backToFacturation = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    navigate(`/${space.slug}/facturation`);
  }, [busy, navigate, space.slug]);

  /* Nouvelle vente depuis la prévisualisation : ferme sans enregistrer et vide le panier */
  const newSale = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    setCart({});
    setClient({ name: "", tel: "" });
    navigate(`/${space.slug}/facturation`);
  }, [busy, navigate, space.slug]);

  const logout = () => onLogout();

  return (
    <>
      <div className={"app" + (collapsed ? " side-collapsed" : "") + (enter ? " enter" : "")} inert={!!pendingInvoice}>
        <Sidebar view={view} onView={goView} onLogout={logout} collapsed={collapsed} onToggle={toggle} canDashboard={canDashboard} />
        <div className="main">
          <Topbar space={space} />
          <Facturation space={space} active={view === "fact"} cart={cart} setCart={setCart} client={client} setClient={setClient} onPrint={openInvoice} busy={busy} />
          {canDashboard && <Dashboard space={space} active={view === "dash"} onNewSale={() => goView("fact")} />}
          <Historique space={space} active={view === "hist"} canCancel={canCancel} />
        </div>
      </div>
      {pendingInvoice && (
        <InvoiceView
          d={pendingInvoice.receipt}
          onBack={backToFacturation}
          onNew={newSale}
          onConfirmPrinted={confirmPrinted}
          onRejectPrinted={rejectPrinted}
          busy={busy}
        />
      )}
      {notice && (
        <div className={"ep-toast " + notice.kind} role="status" aria-live="polite">
          <span>{notice.text}</span>
          <button type="button" className="ep-toast-x" aria-label="Fermer la notification" onClick={dismissNotice}>×</button>
        </div>
      )}
    </>
  );
}

/* Route de connexion d’un espace ou de la Direction */
function LoginRoute({ hotel, spaces, onLogin, isDirection = false }) {
  const navigate = useNavigate();
  const { slug } = useParams();
  const isDir = isDirection || slug === "direction";
  const dbDir = spaces.find((s) => s.isDirection || s.slug === "direction" || s.type === "direction");
  const space = isDir ? (dbDir || DIRECTION) : spaces.find((s) => s.slug === slug);

  useEffect(() => {
    if (space) setSeo(seoFor(hotel, "login", null, space.label));
  }, [hotel, space]);

  if (!space) return <Navigate to="/" replace />;
  return (
    <Login
      space={space}
      onBack={() => navigate("/")}
      onSuccess={(user) => {
        onLogin(user, isDir ? null : space.slug);
        navigate(isDir ? "/direction" : `/${space.slug}/facturation`);
      }}
    />
  );
}

/* Route protégée d’un espace de vente (Facturation, Tableau de bord, Historique) */
function WorkspaceRoute({ spaces, session, onLogout }) {
  const { slug } = useParams();
  const space = spaces.find((s) => s.slug === slug);
  if (!space) return <Navigate to="/" replace />;
  if (space.isDirection || space.type === "direction") {
    return <Navigate to="/direction" replace />;
  }
  if (!session?.utilisateur || session.espace !== space.slug) {
    return <Navigate to={`/${space.slug}/connexion`} replace />;
  }
  return <Workspace key={space.slug} space={space} user={session.utilisateur} onLogout={onLogout} />;
}

/* Route protégée Direction */
function DirectionRoute({ hotel, session, onLogout }) {
  useEffect(() => {
    setSeo([`Direction | ${hotel.nom}`, `Statistiques globales de ${hotel.nom} : chiffre d’affaires, activité par espace, stocks et occupation des chambres.`]);
  }, [hotel]);

  const role = session?.utilisateur?.role;
  if (!session?.utilisateur || (role !== "directeur" && role !== "admin")) {
    return <Navigate to="/direction/connexion" replace />;
  }
  return <Direction user={session.utilisateur} onLogout={onLogout} />;
}

/* Route d’accueil (avec redirection de l’ancienne URL #/admin) */
function HomeRoute({ hotel, spaces }) {
  const navigate = useNavigate();
  const location = useLocation();
  const isLegacyAdmin = /^#\/admin\/?$/.test(location.hash);

  useEffect(() => {
    if (!isLegacyAdmin) setSeo(seoFor(hotel, "home", null, ""));
  }, [hotel, isLegacyAdmin]);

  if (isLegacyAdmin) return <Navigate to="/admin/utilisateurs" replace />;
  return (
    <Home
      spaces={spaces}
      onChoose={(s) => navigate(`/${s.slug}/connexion`)}
      onDirection={() => navigate("/direction/connexion")}
    />
  );
}

/* Application publique avec amorçage des données et restauration de session */
function PublicApp() {
  const navigate = useNavigate();
  const location = useLocation();
  const [boot, setBoot] = useState(null), [session, setSession] = useState(null), [err, setErr] = useState(""), [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true; setErr("");
    Promise.all([
      etablissement(),
      espaces(),
      sessionActive().catch(() => null),
    ]).then(([hotel, spaceList, activeSession]) => {
      if (!alive) return;
      setSession(activeSession);
      setBoot({ hotel, spaces: spaceList });
    }).catch((e) => {
      if (alive) setErr(e.message);
    });
    return () => { alive = false; };
  }, [retry]);

  /* Session expirée (réponse 401 du backend) : retour à la page de connexion correspondante */
  useEffect(() => {
    const h = () => {
      setSession(null);
      const path = location.pathname;
      if (path.startsWith("/direction")) {
        navigate("/direction/connexion", { replace: true });
      } else {
        const seg = path.split("/").filter(Boolean)[0];
        if (seg && seg !== "admin") navigate(`/${seg}/connexion`, { replace: true });
      }
    };
    window.addEventListener("ep:unauthorized", h);
    return () => window.removeEventListener("ep:unauthorized", h);
  }, [location.pathname, navigate]);

  const handleLogin = useCallback((utilisateur, espaceSlug) => {
    setSession({ utilisateur, espace: espaceSlug });
  }, []);

  const handleLogout = useCallback(async () => {
    try { await deconnecter(); } catch { /* la session locale est fermée dans tous les cas */ }
    setSession(null);
    navigate("/");
  }, [navigate]);

  if (!boot) return (
    <div className="ep-boot">
      <span className="brand"><span className="brand-full">Espace<em>Pro</em></span></span>
      {err ? <ErrorState message={err} onRetry={() => setRetry((t) => t + 1)} /> : <><span className="spin" role="status" aria-label="Chargement"></span><span>Préparation de votre espace…</span></>}
    </div>
  );

  return (
    <BootContext.Provider value={boot}>
      <Routes>
        <Route path="/" element={<HomeRoute hotel={boot.hotel} spaces={boot.spaces} />} />
        <Route path="/direction/connexion" element={<LoginRoute isDirection hotel={boot.hotel} spaces={boot.spaces} onLogin={handleLogin} />} />
        <Route path="/direction" element={<DirectionRoute hotel={boot.hotel} session={session} onLogout={handleLogout} />} />
        <Route path="/:slug/connexion" element={<LoginRoute hotel={boot.hotel} spaces={boot.spaces} onLogin={handleLogin} />} />
        <Route path="/:slug" element={<WorkspaceRoute spaces={boot.spaces} session={session} onLogout={handleLogout} />} />
        <Route path="/:slug/:viewSlug" element={<WorkspaceRoute spaces={boot.spaces} session={session} onLogout={handleLogout} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BootContext.Provider>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<Admin />} />
      <Route path="/*" element={<PublicApp />} />
    </Routes>
  );
}

