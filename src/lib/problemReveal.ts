import { useEffect, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

/**
 * Marks what blocks saving, but only once Save or Publish was refused, and brings the first problem
 * into view. `show` opens a question; it must be a stable function.
 */
export function useProblemReveal(sheetRef: RefObject<HTMLElement | null>, show: (key: string) => void) {
  // Questions that existed when Save or Publish was refused; a question added later is not
  // marked red before the next attempt. Null: nothing was refused.
  const [checked, setChecked] = useState<ReadonlySet<string> | null>(null);
  const [revealCount, setRevealCount] = useState(0);

  useEffect(() => {
    if (!revealCount) return;
    const sheet = sheetRef.current;
    const title = sheet?.querySelector<HTMLElement>('#quiz-title[aria-invalid="true"]');
    const question = sheet?.querySelector<HTMLElement>('[data-problems]');
    const target = title ?? question;
    if (!target) return;
    if (!title && question?.dataset.key) {
      const { key } = question.dataset;
      // The question may be behind the open one: it is shown before it takes focus.
      queueMicrotask(() => {
        flushSync(() => show(key));
        question.querySelector<HTMLElement>('[data-problem-list]')?.focus();
      });
      if (question.hidden) return;
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    (title ?? question?.querySelector<HTMLElement>('[data-problem-list]'))?.focus({ preventScroll: true });
  }, [revealCount, sheetRef, show]);

  return {
    shown: checked !== null,
    isChecked: (key: string) => checked?.has(key) ?? false,
    reveal: (keys: readonly string[]) => {
      setChecked(new Set(keys));
      setRevealCount((count) => count + 1);
    },
    hide: () => setChecked(null),
  };
}
