import type { DraftQuestion } from '../lib/editor';
import { clock } from '../lib/format';
import { Logo } from '../ui/Logo';

/**
 * The open question as a participant sees it on a phone, drawn as it is being written. A picture
 * only: it is hidden from screen readers, which read the same words in the fields beside it.
 */
export function PhonePreview({ question, seconds }: { question: DraftQuestion; seconds: number }) {
  return (
    <figure className="sticky top-6">
      <div
        aria-hidden="true"
        className="ground flex min-h-[30rem] flex-col overflow-hidden rounded-[2rem] px-4 pt-5 pb-4"
      >
        <div className="flex items-center justify-between font-semibold">
          <Logo className="text-base" />
          <span className="tabular">{clock(seconds)}</span>
        </div>
        <p className="mt-5 text-xl leading-tight font-bold break-words">
          {question.prompt.trim() || 'Your question'}
        </p>
        <div className="mt-4 mb-4 grid gap-1.5 text-small">
          {question.type === 'text' ? (
            <span className="rounded-full bg-surface px-4 py-3 text-ink-soft">Your answer</span>
          ) : (
            question.options.map((option, index) => (
              <span
                key={index}
                className="flex min-h-11 items-center gap-2.5 rounded-[1.375rem] bg-surface py-1.5 pr-3.5 pl-3 leading-tight font-medium"
              >
                <span
                  className="bubble [--bubble-size:1.25rem]"
                  data-shape={question.type === 'multiple' ? 'square' : undefined}
                />
                <span className="min-w-0 break-words">{option.text.trim() || `Option ${index + 1}`}</span>
              </span>
            ))
          )}
        </div>
        <span className="mt-auto rounded-full bg-mark py-2.5 text-center text-small font-semibold text-on-mark">
          Mark answer
        </span>
      </div>
      <figcaption className="mt-2 text-center text-ink-soft">What people see</figcaption>
    </figure>
  );
}
