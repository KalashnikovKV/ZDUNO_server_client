import type { EditorQuestion } from '../api/types';
import { OptionBubble } from '../ui/OptionBubble';

/** A read-only answer key: right options filled in, accepted typed answers listed. */
export function KeyPreview({
  questions,
  className = '',
}: {
  questions: EditorQuestion[];
  className?: string;
}) {
  return (
    <ol className={`grid card gap-4 p-5 ${className}`}>
      {questions.map((question, index) => (
        <li key={question.id ?? index} className="grid grid-cols-[1.75rem_1fr] gap-x-2">
          <span className="tabular font-semibold text-ink-soft">{index + 1}</span>
          <div>
            <p className="font-medium">{question.prompt}</p>
            {question.type === 'text' ? (
              <p className="mt-1 text-small text-ink-soft">
                Typed answer: <span className="text-ink">{question.answers.join(' / ')}</span>
              </p>
            ) : (
              <ul className="mt-1.5 grid gap-1">
                {question.options.map((option, i) => (
                  <li key={i} className="flex items-center gap-2 text-small">
                    <OptionBubble index={i} marked={option.correct} several={question.type === 'multiple'} />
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
