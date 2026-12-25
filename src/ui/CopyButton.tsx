import { useEffect, useState } from 'react';

/**
 * Copies text to the clipboard. The button keeps its name; what happened is said beside it, in a
 * status region a screen reader announces.
 */
export function CopyButton({
  text,
  label = 'Copy',
  className = '',
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = window.setTimeout(() => setState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        className={`btn btn-secondary ${className}`}
        onClick={() => {
          navigator.clipboard.writeText(text).then(
            () => setState('copied'),
            () => setState('failed'),
          );
        }}
      >
        {label}
      </button>
      <span role="status" className="text-sm text-graphite-soft">
        {state === 'copied' ? 'Copied.' : state === 'failed' ? 'Could not copy: select it and copy.' : ''}
      </span>
    </span>
  );
}
