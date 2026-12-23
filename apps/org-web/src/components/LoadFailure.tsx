export function LoadFailure({ message, onRetry }: { readonly message: string; readonly onRetry: () => void }) {
  return <div className="empty" role="alert"><h2>This could not be loaded</h2><p>{message}</p><button type="button" className="button" onClick={onRetry}>Try again</button></div>;
}
