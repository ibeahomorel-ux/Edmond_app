/* Message d’erreur de chargement avec bouton « Réessayer » */
export default function ErrorState({ message, onRetry }) {
  return (
    <div className="adm-err" role="alert">
      <b>Chargement impossible</b>
      <span>{message}</span>
      {onRetry && <button type="button" className="adm-btn adm-primary" onClick={onRetry}>Réessayer</button>}
    </div>
  );
}
