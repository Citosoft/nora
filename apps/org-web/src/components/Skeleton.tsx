/** Placeholder rows in the shape of what is loading, so the page does not jump when it arrives. */
export function Skeleton({ label, rows = 6 }: { readonly label: string; readonly rows?: number }) {
  return (
    <div className="skeleton" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => <div key={index} aria-hidden="true"><i /><i /><i /></div>)}
    </div>
  );
}
