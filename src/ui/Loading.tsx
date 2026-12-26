export function Loading({ className = 'py-10' }: { className?: string }) {
  return (
    <div role="status" className={`loading-dots ${className}`}>
      <span className="sr-only">Loading…</span>
      <i aria-hidden="true" />
      <i aria-hidden="true" />
      <i aria-hidden="true" />
    </div>
  );
}
