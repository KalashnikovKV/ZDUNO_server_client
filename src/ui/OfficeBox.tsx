export interface OfficeFigure {
  label: string;
  value: string | number;
  /** The figure the box is for: written larger. One per box. */
  main?: boolean;
  /** Needs fixing before going on: written in red pen. */
  flag?: boolean;
}

/**
 * The "For office use" box of a printed form: labels in form ink across the top, figures in graphite
 * under them. A table, so each figure is read out with its label.
 */
export function OfficeBox({ figures, className = '' }: { figures: OfficeFigure[]; className?: string }) {
  return (
    <table className={`office-box ${className}`}>
      <caption>For office use</caption>
      <thead>
        <tr>
          {figures.map((figure) => (
            <th key={figure.label} scope="col">
              {figure.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          {figures.map((figure) => (
            <td
              key={figure.label}
              data-main={figure.main ? '' : undefined}
              data-flag={figure.flag ? '' : undefined}
            >
              {figure.value}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
