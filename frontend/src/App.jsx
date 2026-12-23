import { useCallback, useEffect, useRef, useState } from "react";
import { etablissement, espaces, creerFacture, deconnecter, MODE } from "./services/api";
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

/* Application connectée : barre latérale + 3 vues (Facturation, Tableau de bord, Historique) + ticket de facture */
function Workspace({ space, user, onLogout }) {
  const hotel = useHotel();
  const canDashboard = user?.role === "gerant" || user?.role === "admin";
  const canCancel = canDashboard || !!user?.peutAnnuler;
  const [view, setView] = useState("fact");
  const [cart, setCart] = useState({}), [client, setClient] = useState({ name: "", tel: "" });
  const [pendingInvoice, setPendingInvoice] = useState(null), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const noticeTimerRef = useRef(null);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem("edmond-side") === "1"; } catch { return false; } });
  const [enter, setEnter] = useState(true);

  useEffect(() => { const t = setTimeout(() => setEnter(false), 1800); return () => clearTimeout(t); }, []);   // entrée animée
  useEffect(() => () => { if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current); }, []);
  useEffect(() => { if (view === "dash" && !canDashboard) setView("fact"); }, [view, canDashboard]);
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
      setView("fact");
      showNotice("ok", `Facture #${f.numero} enregistrée avec succès.`);
    } finally { setBusy(false); }
  };

  /* Confirmation « Non » après impression : n’enregistre rien et redirige vers la facturation (panier conservé) */
  const rejectPrinted = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    setView("fact");
    showNotice("warn", "Facture non enregistrée : l’impression n’a pas été confirmée.");
  }, [busy, showNotice]);

  /* Retour avant impression : ferme la prévisualisation sans enregistrer, panier conservé */
  const backToFacturation = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    setView("fact");
  }, [busy]);

  /* Nouvelle vente depuis la prévisualisation : ferme sans enregistrer et vide le panier */
  const newSale = useCallback(() => {
    if (busy) return;
    setPendingInvoice(null);
    setCart({});
    setClient({ name: "", tel: "" });
    setView("fact");
  }, [busy]);

  const logout = async () => { try { await deconnecter(); } catch { /* la session locale est fermée dans tous les cas */ } onLogout(); };

  return (
    <>
      <div className={"app" + (collapsed ? " side-collapsed" : "") + (enter ? " enter" : "")} inert={!!pendingInvoice}>
        <Sidebar view={view} onView={setView} onLogout={logout} collapsed={collapsed} onToggle={toggle} canDashboard={canDashboard} />
        <div className="main">
          <Topbar space={space} />
          <Facturation space={space} active={view === "fact"} cart={cart} setCart={setCart} client={client} setClient={setClient} onPrint={openInvoice} busy={busy} />
          {canDashboard && <Dashboard space={space} active={view === "dash"} onNewSale={() => setView("fact")} />}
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

/* Écrans : accueil → connexion → application */
const DIRECTION = { slug: "direction", label: "Direction", short: "Direction" };   // « espace » de connexion du directeur (pas une caisse)

function Screens({ hotel, spaces }) {
  const [screen, setScreen] = useState("home"), [space, setSpace] = useState(spaces[0]), [user, setUser] = useState(null);
  useEffect(() => { if (screen !== "app" && screen !== "direction") setSeo(seoFor(hotel, screen, null, space.label)); }, [screen, space, hotel]);
  useEffect(() => { if (screen === "direction") setSeo([`Direction | ${hotel.nom}`, `Statistiques globales de ${hotel.nom} : chiffre d’affaires, activité par espace, stocks et occupation des chambres.`]); }, [screen, hotel]);
  /* Session expirée (réponse 401 du backend) : retour à la connexion */
  useEffect(() => {
    const h = () => { setUser(null); setScreen((s) => (s === "app" || s === "direction" ? "login" : s)); };
    window.addEventListener("ep:unauthorized", h); return () => window.removeEventListener("ep:unauthorized", h);
  }, []);

  const goHome = async () => { try { await deconnecter(); } catch { /* la session locale est fermée dans tous les cas */ } setUser(null); setScreen("home"); };
  if (screen === "home") return <Home spaces={spaces} onChoose={(s) => { setSpace(s); setScreen("login"); }} onDirection={() => { setSpace(DIRECTION); setScreen("login"); }} />;
  if (screen === "login") return <Login space={space} onBack={() => setScreen("home")} onSuccess={(u) => { setUser(u); setScreen(space.slug === "direction" ? "direction" : "app"); }} />;
  if (screen === "direction") return <Direction user={user} onLogout={goHome} />;
  return <Workspace key={space.slug} space={space} user={user} onLogout={() => { setUser(null); setScreen("home"); }} />;   // la déconnexion ramène à la page d’accueil
}

/* Chargement des données d’amorçage du backend : établissement + espaces de travail */
const isAdminUrl = () => /\/admin\/?$/.test(location.pathname) || /^#\/admin\/?$/.test(location.hash);

function PublicApp() {
  const [boot, setBoot] = useState(null), [err, setErr] = useState(""), [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true; setErr("");
    Promise.all([etablissement(), espaces()]).then(([hotel, spaces]) => { if (alive) setBoot({ hotel, spaces }); })
      .catch((e) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [retry]);

  if (!boot) return (
    <div className="ep-boot">
      <span className="brand"><span className="brand-full">Espace<em>Pro</em></span></span>
      {err ? <ErrorState message={err} onRetry={() => setRetry((t) => t + 1)} /> : <><span className="spin" role="status" aria-label="Chargement"></span><span>Préparation de votre espace…</span></>}
    </div>
  );
  return <BootContext.Provider value={boot}><Screens hotel={boot.hotel} spaces={boot.spaces} /></BootContext.Provider>;
}

export default function App() {
  return isAdminUrl() ? <Admin /> : <PublicApp />;
}

