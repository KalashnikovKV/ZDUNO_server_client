import { optionLetter } from '../lib/format';

/**
 * An option's lettered bubble as a picture: filled when it is marked (or is in the key), square when
 * several can be. Whoever draws it also says in words what the filling means.
 */
export function OptionBubble({
  index,
  marked,
  several,
  className = '[--bubble-size:1.375rem]',
}: {
  index: number;
  marked: boolean;
  /** A question with several answers: a square. */
  several: boolean;
  /** The size, when it is not the small one of lists. */
  className?: string;
}) {
  return (
    <span
      className={`bubble ${className}`}
      data-marked={marked || undefined}
      data-shape={several ? 'square' : undefined}
      aria-hidden="true"
    >
      <span>{optionLetter(index)}</span>
    </span>
  );
}
