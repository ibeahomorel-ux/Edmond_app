import { IcArrowLeft, IcPrinter } from "../icons";
import { useEffect } from "react";
import Receipt from "./Receipt";

/* Page séparée du ticket de facture (ouverte par « Imprimer la facture ») */
export default function InvoiceView({ d, onBack, onNew, onPrint }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onBack(); };
    document.addEventListener("keydown", k);
    document.getElementById("inv-print")?.focus();
    document.getElementById("view-invoice").scrollTop = 0;
    return () => document.removeEventListener("keydown", k);
  }, [onBack]);
  return (
    <section className="inv-view" id="view-invoice" aria-label="Facture">
      <div className="inv-bar">
        <button className="h-btn" id="inv-back" type="button" onClick={onBack}><IcArrowLeft aria-hidden="true" />Retour à la facturation</button>
        <div className="inv-bar-r">
          <button className="h-btn" id="inv-new" type="button" onClick={onNew}>Nouvelle vente</button>
          <button className="h-btn primary" id="inv-print" type="button" onClick={onPrint}><IcPrinter aria-hidden="true" />Imprimer</button>
        </div>
      </div>
      <div id="inv-host"><Receipt d={d} /></div>
    </section>
  );
}
