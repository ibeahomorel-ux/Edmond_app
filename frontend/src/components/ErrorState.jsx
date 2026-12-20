/* Message d’erreur de chargement avec bouton « Réessayer » */
export default function ErrorState({ message, onRetry }) {
  return (
    <div className="ep-err" role="alert">
      <b>Chargement impossible</b>
      <span>{message}</span>
      {onRetry && <button type="button" className="h-btn primary" onClick={onRetry}>Réessayer</button>}
    </div>
  );
}
