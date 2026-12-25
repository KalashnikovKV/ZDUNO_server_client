export function Loading({ className = 'px-5 py-8 sm:px-8' }: { className?: string }) {
  return (
    <div role="status" className={`loading-rows ${className}`}>
      <span className="sr-only">Loading…</span>
      <span aria-hidden="true" className="loading-rows-line" />
      <span aria-hidden="true" className="loading-rows-line" />
      <span aria-hidden="true" className="loading-rows-line" />
    </div>
  );
}
