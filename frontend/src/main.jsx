import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
/* Feuilles de style : l’ordre compte (cascade CSS), ne pas le modifier */
import "./styles/00-react.css";
import "./styles/01-tokens.css";
import "./styles/02-layout.css";
import "./styles/03-facturation.css";
import "./styles/04-historique.css";
import "./styles/05-tableau-bord.css";
import "./styles/06-connexion.css";
import "./styles/07-accueil.css";
import "./styles/08-responsive.css";
import "./styles/09-motion.css";
import "./styles/10-skeleton.css";
import "./styles/11-navbar.css";
import "./styles/12-connexion-accueil.css";
import "./styles/13-theme.css";
import "./styles/14-logo-client.css";
import "./styles/15-annulation.css";
import "./styles/16-ticket.css";
import "./styles/17-finitions.css";
import "./styles/18-detail-facture.css";
import "./styles/19-icons.css";
import "./styles/20-etats-api.css";
import "./styles/21-admin.css";
import "./styles/22-direction.css";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
