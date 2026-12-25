import type { EditorQuestion } from '../api/api';

const LETTERS = 'ABCDEFGHIJ';

/** A read-only answer key: right options filled in, accepted typed answers listed. */
export function KeyPreview({
  questions,
  className = '',
}: {
  questions: EditorQuestion[];
  className?: string;
}) {
  return (
    <ol className={`grid gap-4 rounded-[4px] border border-form-line bg-sheet p-4 sm:p-5 ${className}`}>
      {questions.map((question, index) => (
        <li key={question.id ?? index} className="grid grid-cols-[1.75rem_1fr] gap-x-2">
          <span className="condensed tabular font-semibold text-form">{index + 1}</span>
          <div>
            <p className="font-medium">{question.prompt}</p>
            {question.type === 'text' ? (
              <p className="mt-1 text-sm text-graphite-soft">
                Typed answer: <span className="text-graphite">{question.answers.join(' / ')}</span>
              </p>
            ) : (
              <ul className="mt-1.5 grid gap-1">
                {question.options.map((option, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <span
                      className="bubble [--bubble-size:1.375rem]"
                      data-marked={option.correct || undefined}
                      data-shape={question.type === 'multiple' ? 'square' : undefined}
                      aria-hidden="true"
                    >
                      <span>{LETTERS[i]}</span>
                    </span>
                    <span>
                      {option.text}
                      {option.correct ? <span className="sr-only"> (correct)</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
