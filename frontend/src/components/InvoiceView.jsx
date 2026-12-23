import { IcArrowLeft, IcPrinter } from "../icons";
import { useEffect, useRef, useState } from "react";
import Receipt from "./Receipt";

/* Fenêtre de confirmation après l’impression du ticket */
function PrintConfirmDialog({ onYes, onNo, busy, error }) {
  const dlg = useRef(null);
  useEffect(() => {
    const el = dlg.current;
    if (el && !el.open) el.showModal();
    el?.focus();
  }, []);

  return (
    <dialog
      className="dlg inv-confirm-dlg"
      id="inv-confirm-dlg"
      ref={dlg}
      tabIndex={-1}
      aria-labelledby="inv-confirm-title"
      aria-describedby="inv-confirm-desc"
      onCancel={(e) => e.preventDefault()}
    >
      <div className="inv-confirm-body">
        <h2 id="inv-confirm-title">Confirmation d’impression</h2>
        <p className="inv-confirm-question" id="inv-confirm-desc">
          La facture a-t-elle été imprimée ?
        </p>
        <p className="dlg-sub">
          Répondez « Oui » pour enregistrer la facture, ou « Non » pour retourner à la facturation sans l’enregistrer.
        </p>
        <p className="dlg-err" id="inv-confirm-err" role="alert">{error}</p>
        <div className="dlg-actions">
          <button type="button" className="h-btn" id="inv-confirm-no" disabled={busy} onClick={onNo}>
            Non
          </button>
          <button type="button" className="h-btn primary" id="inv-confirm-yes" disabled={busy} onClick={onYes}>
            {busy ? "Enregistrement…" : "Oui"}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/* Page séparée du ticket de facture (ouverte par « Imprimer la facture »).
   La facture n’est enregistrée en base qu’après confirmation explicite de l’impression. */
export default function InvoiceView({ d, onBack, onNew, onConfirmPrinted, onRejectPrinted, busy = false }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const printPendingRef = useRef(false);
  const fallbackTimerRef = useRef(null);

  useEffect(() => {
    document.getElementById("inv-print")?.focus();
    const view = document.getElementById("view-invoice");
    if (view) view.scrollTop = 0;
  }, []);

  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape" && !confirmOpen && !busy) onBack();
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [onBack, confirmOpen, busy]);

  useEffect(() => {
    const openConfirm = () => {
      if (!printPendingRef.current) return;
      printPendingRef.current = false;
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      setSaveErr("");
      setConfirmOpen(true);
    };
    window.addEventListener("afterprint", openConfirm);
    return () => {
      window.removeEventListener("afterprint", openConfirm);
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
    };
  }, []);

  const handlePrint = () => {
    if (confirmOpen || busy) return;
    setSaveErr("");
    printPendingRef.current = true;
    window.print();
    // Filet de sécurité si le navigateur ne déclenche pas « afterprint » après fermeture de la fenêtre d’impression
    if (printPendingRef.current) {
      if (fallbackTimerRef.current !== null) window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = window.setTimeout(() => {
        fallbackTimerRef.current = null;
        if (printPendingRef.current) {
          printPendingRef.current = false;
          setConfirmOpen(true);
        }
      }, 150);
    }
  };

  const handleConfirmYes = async () => {
    setSaveErr("");
    try {
      await onConfirmPrinted();
    } catch (e) {
      setSaveErr(e?.message || "Impossible d’enregistrer la facture. Veuillez réessayer.");
    }
  };

  const handleConfirmNo = () => {
    if (busy) return;
    setConfirmOpen(false);
    setSaveErr("");
    onRejectPrinted();
  };

  return (
    <section className="inv-view" id="view-invoice" aria-label="Prévisualisation de la facture">
      <div className="inv-bar">
        <button className="h-btn" id="inv-back" type="button" disabled={busy || confirmOpen} onClick={onBack}><IcArrowLeft aria-hidden="true" />Modifier la facture</button>
        <div className="inv-bar-r">
          <button className="h-btn" id="inv-new" type="button" disabled={busy || confirmOpen} onClick={onNew}>Abandonner et vider</button>
          <button className="h-btn primary" id="inv-print" type="button" disabled={busy || confirmOpen} onClick={handlePrint}><IcPrinter aria-hidden="true" />Imprimer</button>
        </div>
      </div>
      {d.preview && (
        <p className="inv-preview-note" role="status">
          Étape finale : vérifiez le ticket, cliquez sur « Imprimer », puis confirmez l’impression pour enregistrer la facture.
        </p>
      )}
      <div id="inv-host"><Receipt d={d} /></div>
      {confirmOpen && (
        <PrintConfirmDialog
          onYes={handleConfirmYes}
          onNo={handleConfirmNo}
          busy={busy}
          error={saveErr}
        />
      )}
    </section>
  );
}
