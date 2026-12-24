import { useCallback, useEffect, useState } from "react";
import { etablissement, espaces, creerFacture, deconnecter, MODE } from "./services/api";
import { BootContext, useHotel } from "./context";
import { installRipple } from "./utils";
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
import { receiptData } from "./components/Receipt";

/* Titres et descriptions SEO de chaque page (mis à jour à chaque changement de page) */
function seoFor(hotel, screen, view, label) {
  const h = hotel.nom;
  if (screen === "home") return [`${h} – Caisse et facturation | ${hotel.ville}`, `Caisse et facturation de ${h} à ${hotel.ville}. Encaissez, imprimez vos factures et suivez vos ventes.`];
  if (screen === "login") return [`Connexion ${label} | ${h}`, `Connectez-vous à l’espace ${label} de ${h} pour accéder à la caisse, au tableau de bord et à l’historique des factures.`];
  return {
    fact: [`Facturation – ${label} | ${h}`, `Caisse de l’espace ${label} : ajoutez les articles, ajustez les quantités et imprimez la facture.`],
    dash: [`Tableau de bord – ${label} | ${h}`, `Suivez le chiffre d’affaires, les produits les plus vendus et la répartition des ventes de l’espace ${label}.`],
    hist: [`Historique des factures – ${label} | ${h}`, `Retrouvez les factures de l’espace ${label} par numéro ou par date et consultez le détail de chaque vente.`],
  }[view];
}
const setSeo = ([t, d]) => { document.title = t; document.querySelector('meta[name="description"]')?.setAttribute("content", d); };

/* Application connectée : barre latérale + 3 vues (Facturation, Tableau de bord, Historique) + ticket de facture */
function Workspace({ space, onLogout }) {
  const hotel = useHotel();
  const [view, setView] = useState("fact");
  const [cart, setCart] = useState({}), [client, setClient] = useState({ name: "", tel: "" });
  const [invoice, setInvoice] = useState(null), [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem("edmond-side") === "1"; } catch { return false; } });
  const [enter, setEnter] = useState(true);

  useEffect(() => { const t = setTimeout(() => setEnter(false), 1800); return () => clearTimeout(t); }, []);   // entrée animée
  const toggle = () => setCollapsed((v) => { const n = !v; try { localStorage.setItem("edmond-side", n ? "1" : "0"); } catch { /* stockage indisponible */ } return n; });

  useEffect(() => {
    if (invoice) { document.title = "Facture " + invoice.no + " | Espace Pro"; return; }   // proposé comme nom de fichier par « Enregistrer en PDF »
    setSeo(seoFor(hotel, "app", view, space.label));
  }, [view, space.label, invoice, hotel]);
  useEffect(() => { document.body.classList.toggle("inv-open", !!invoice); return () => document.body.classList.remove("inv-open"); }, [invoice]);

  /* « Imprimer la facture » : le backend enregistre la facture (numéro, date et total calculés côté serveur),
     puis le ticket renvoyé s’ouvre sur une page séparée. */
  const openInvoice = async ({ rows, name, tel }) => {
    setBusy(true);
    try {
      const f = await creerFacture(space.slug, { nom: name, tel, lignes: rows });
      setInvoice(receiptData(f, space));
    } finally { setBusy(false); }
  };
  /* La facture est enregistrée : au retour, la caisse repart d’une facture vide (sinon on créerait un doublon) */
  const endSale = useCallback(() => { setInvoice(null); setCart({}); setClient({ name: "", tel: "" }); }, []);
  const logout = async () => { try { await deconnecter(); } catch { /* la session locale est fermée dans tous les cas */ } onLogout(); };

  return (
    <>
      <div className={"app" + (collapsed ? " side-collapsed" : "") + (enter ? " enter" : "")} inert={!!invoice}>
        <Sidebar view={view} onView={setView} onLogout={logout} collapsed={collapsed} onToggle={toggle} />
        <div className="main">
          <Topbar space={space} />
          <Facturation space={space} active={view === "fact"} cart={cart} setCart={setCart} client={client} setClient={setClient} onPrint={openInvoice} busy={busy} />
          <Dashboard space={space} active={view === "dash"} onNewSale={() => setView("fact")} />
          <Historique space={space} active={view === "hist"} />
        </div>
      </div>
      {invoice && <InvoiceView d={invoice} onBack={endSale} onNew={endSale} onPrint={() => window.print()} />}
    </>
  );
}

/* Écrans : accueil → connexion → application */
const DIRECTION = { slug: "direction", label: "Direction", short: "Direction" };   // « espace » de connexion du directeur (pas une caisse)

function Screens({ hotel, spaces }) {
  const [screen, setScreen] = useState("home"), [space, setSpace] = useState(spaces[0]), [user, setUser] = useState(null);
  useEffect(installRipple, []);
  useEffect(() => { if (screen !== "app" && screen !== "direction") setSeo(seoFor(hotel, screen, null, space.label)); }, [screen, space, hotel]);
  useEffect(() => { if (screen === "direction") setSeo([`Direction | ${hotel.nom}`, `Statistiques globales de ${hotel.nom} : chiffre d’affaires, activité par espace, stocks et occupation des chambres.`]); }, [screen, hotel]);
  /* Session expirée (réponse 401 du backend) : retour à la connexion */
  useEffect(() => {
    const h = () => setScreen((s) => (s === "app" || s === "direction" ? "login" : s));
    window.addEventListener("ep:unauthorized", h); return () => window.removeEventListener("ep:unauthorized", h);
  }, []);

  const goHome = async () => { try { await deconnecter(); } catch { /* la session locale est fermée dans tous les cas */ } setScreen("home"); };
  if (screen === "home") return <Home spaces={spaces} onChoose={(s) => { setSpace(s); setScreen("login"); }} onDirection={() => { setSpace(DIRECTION); setScreen("login"); }} />;
  if (screen === "login") return <Login space={space} onBack={() => setScreen("home")} onSuccess={(u) => { setUser(u); setScreen(space.slug === "direction" ? "direction" : "app"); }} />;
  if (screen === "direction") return <Direction user={user} onLogout={goHome} />;
  return <Workspace key={space.slug} space={space} onLogout={() => setScreen("home")} />;   // la déconnexion ramène à la page d’accueil
}

/* Chargement des données d’amorçage du backend : établissement + espaces de travail */
/* Page cachée /admin (ou #/admin pour un hébergement statique) : aucun lien dans l’application */
const isAdminUrl = () => /\/admin\/?$/.test(location.pathname) || /^#\/admin\/?$/.test(location.hash);

export default function App() {
  return isAdminUrl() ? <Admin /> : <Public />;
}

function Public() {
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
      {err ? <ErrorState message={err} onRetry={() => setRetry((t) => t + 1)} /> : <><span className="spin" role="status" aria-label="Chargement"></span><span>Chargement…</span></>}
    </div>
  );
  return <BootContext.Provider value={boot}><Screens hotel={boot.hotel} spaces={boot.spaces} /></BootContext.Provider>;
}

