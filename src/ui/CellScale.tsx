/** What each of the ten cells shows; half a cell (5 %) is the finest step. */
type CellFill = 'full' | 'half' | 'empty';

/**
 * Ten cells for a share from 0 to 100. Any share above zero shows at least half a cell and anything
 * short of 100 % leaves part of a cell blank, so a few answers or one missing answer stay visible.
 */
function cellFills(percent: number | null): CellFill[] {
  const share = Math.min(100, Math.max(0, percent ?? 0));
  let halves = Math.round(share / 5);
  if (share > 0 && halves === 0) halves = 1;
  if (share < 100 && halves === 20) halves = 19;
  return Array.from({ length: 10 }, (_, index) =>
    halves >= (index + 1) * 2 ? 'full' : halves === index * 2 + 1 ? 'half' : 'empty',
  );
}

/**
 * A printed scale of ten cells, filled in graphite by share. With a `label` it is one image the screen
 * reader names in words; without one it is decoration beside a number that is already read out.
 */
export function CellScale({
  percent,
  label,
  className = '',
}: {
  percent: number | null;
  label?: string;
  className?: string;
}) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <span className={`cell-scale ${className}`} {...a11y}>
      {cellFills(percent).map((fill, index) => (
        <span key={index} data-fill={fill === 'empty' ? undefined : fill} />
      ))}
    </span>
  );
}
