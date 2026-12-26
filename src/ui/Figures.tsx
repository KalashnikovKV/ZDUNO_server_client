export interface Figure {
  label: string;
  value: string | number;
}

/** Totals side by side, each number under its name. */
export function Figures({ figures, className = '' }: { figures: Figure[]; className?: string }) {
  return (
    <dl className={`figures ${className}`}>
      {figures.map((figure) => (
        <div key={figure.label}>
          <dt className="caption">{figure.label}</dt>
          <dd>{figure.value}</dd>
        </div>
      ))}
    </dl>
  );
}
