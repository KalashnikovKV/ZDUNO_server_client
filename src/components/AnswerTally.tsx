import type { QuizResults } from '../api/api';
import type { ReactNode } from 'react';
import { clip, plural } from '../lib/format';
import { PenMark } from '../ui/PenMark';

const LETTERS = 'ABCDEFGHIJ';

type ResultQuestion = QuizResults['questions'][number];

/**
 * What people answered to one question, folded away until asked for. Options show how many sheets
 * marked each one, with the key filled in; typed answers are grouped the way the server grades them.
 */
export function AnswerTally({ question }: { question: ResultQuestion }) {
  if (question.answered === 0) return null;
  const rejected = question.typed.some((group) => !group.correct);
  return (
    <details className="col-start-2 mt-2 sm:col-end-4">
      <summary
        className="w-fit cursor-pointer text-sm font-semibold text-form-strong hover:underline pointer-coarse:py-3"
        aria-label={`What people answered: ${clip(question.prompt, 60)}`}
      >
        What people answered
      </summary>
      <div className="mt-2 rounded-[4px] border border-form-line bg-sheet px-3 py-3 sm:px-4">
        <p className="mb-2 text-sm text-graphite-soft">
          {plural(question.answered, 'sheet')} answered this question
          {question.type === 'multiple' ? '; one sheet can mark several options' : ''}.
        </p>
        {question.type === 'text' ? (
          <>
            <ul className="grid gap-1.5">
              {question.typed.map((group) => (
                <TallyRow
                  key={group.text}
                  marker={<TypedMark correct={group.correct} />}
                  text={group.text}
                  verdict={group.correct ? 'accepted' : 'not accepted'}
                  count={group.count}
                  of={question.answered}
                />
              ))}
            </ul>
            {question.typedNotShown > 0 ? (
              <p className="mt-2 text-sm text-graphite-soft">
                Plus {plural(question.typedNotShown, 'rarer answer')}, in the CSV.
              </p>
            ) : null}
            {rejected ? (
              <p className="mt-2 text-sm text-graphite-soft">
                Should one of these count? Copy the quiz and add it to the accepted answers: a live quiz keeps
                its key.
              </p>
            ) : null}
          </>
        ) : (
          <ul className="grid gap-1.5">
            {question.options.map((option, index) => (
              <TallyRow
                key={index}
                marker={
                  <span
                    className="bubble [--bubble-size:1.375rem]"
                    data-marked={option.correct || undefined}
                    data-shape={question.type === 'multiple' ? 'square' : undefined}
                    aria-hidden="true"
                  >
                    <span>{LETTERS[index]}</span>
                  </span>
                }
                text={option.text}
                verdict={option.correct ? 'correct' : undefined}
                count={option.chosen}
                of={question.answered}
              />
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

function TallyRow({
  marker,
  text,
  verdict,
  count,
  of,
}: {
  marker: ReactNode;
  text: string;
  verdict?: string;
  count: number;
  of: number;
}) {
  const share = of > 0 ? Math.round((count / of) * 100) : 0;
  return (
    <li className="grid grid-cols-[1.375rem_minmax(0,1fr)_auto] items-center gap-x-2 text-sm sm:grid-cols-[1.375rem_minmax(0,1fr)_12rem_auto]">
      {marker}
      <span className="break-words">
        {text}
        {verdict ? <span className="sr-only"> ({verdict})</span> : null}
        <span className="sr-only">
          : {count} of {of}
        </span>
      </span>
      <span className="hidden h-2 overflow-hidden rounded-[2px] bg-form-tint sm:block" aria-hidden="true">
        <span className="block h-full bg-form" style={{ width: `${share}%` }} />
      </span>
      <span className="condensed tabular min-w-[2ch] text-right font-semibold" aria-hidden="true">
        {count}
      </span>
    </li>
  );
}

/** Same marks as the answer strip in the results table: filled = right, red-pen cross = wrong. */
function TypedMark({ correct }: { correct: boolean }) {
  return (
    <span
      className={`grid h-4 w-4 place-items-center justify-self-center rounded-[2px] border-[1.5px] ${
        correct ? 'border-graphite bg-graphite' : 'border-pen/70'
      }`}
      aria-hidden="true"
    >
      {correct ? null : <PenMark kind="cross" className="h-3.5 w-3.5 [&_path]:[animation:none]" />}
    </span>
  );
}
