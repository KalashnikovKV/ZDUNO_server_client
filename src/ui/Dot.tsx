import { Mark, type MarkKind } from './Mark';

const WORDS: Record<MarkKind, string> = { tick: 'Correct', cross: 'Not correct', blank: 'No answer' };

const dotKind = (mark: boolean | null): MarkKind => (mark === null ? 'blank' : mark ? 'tick' : 'cross');

/** One answer as a small bubble: filled when right, with a cross when wrong, dashed without one. */
export function Dot({ mark, spoken, small }: { mark: boolean | null; spoken?: boolean; small?: boolean }) {
  const kind = dotKind(mark);
  return (
    <span
      className={`dot ${small ? 'dot-small' : ''}`}
      data-kind={kind}
      {...(spoken ? { role: 'img', 'aria-label': WORDS[kind] } : { 'aria-hidden': true })}
    >
      {kind === 'cross' ? <Mark kind="cross" plain className="h-3/4 w-3/4" /> : null}
    </span>
  );
}
