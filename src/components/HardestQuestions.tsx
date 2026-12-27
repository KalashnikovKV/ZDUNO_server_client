import type { ResultQuestion } from '../api/types';
import { hardestFirst, hardestOf } from '../lib/ranking';
import { CellScale } from '../ui/CellScale';
import { AnswerTally } from './AnswerTally';

/** How each question went, the ones to explain again first. */
export function HardestQuestions({ questions }: { questions: ResultQuestion[] }) {
  const hardest = hardestOf(questions);
  const anyAnswers = questions.some((question) => question.answered > 0);
  return (
    <section className="no-print" aria-labelledby="items-title">
      <header className="pb-4 pt-6">
        <h2 id="items-title" className="text-heading">
          Hardest questions first
        </h2>
        <p className="text-ink-soft">
          How many of those who answered were right. Open a question to see what people chose.
        </p>
      </header>
      {anyAnswers ? (
        <ol className="mt-4 grid gap-2">
          {hardestFirst(questions).map((question) => (
            <li
              key={question.id}
              className={`grid grid-cols-[2rem_1fr] gap-x-2 rounded-2xl p-3 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(10rem,18rem)] sm:items-center sm:gap-x-4 ${question.id === hardest?.id ? 'bg-highlight' : ''}`}
            >
              <span className="tabular text-lg font-semibold text-ink-soft">{question.position}</span>
              <p className="min-w-0 leading-snug">{question.prompt}</p>
              <div className="col-start-2 mt-1.5 sm:col-start-3 sm:mt-0">
                <CellScale
                  percent={question.correctPercent}
                  label={
                    question.correctPercent === null
                      ? 'No answers yet'
                      : `${question.correctPercent}% correct of ${question.answered} answers`
                  }
                />
                <p className="mt-1 text-small" aria-hidden="true">
                  {question.correctPercent === null
                    ? 'No answers yet'
                    : `${question.correctPercent}% correct, ${question.correct} of ${question.answered}`}
                </p>
              </div>
              <AnswerTally question={question} />
            </li>
          ))}
        </ol>
      ) : (
        <p className="pt-3 text-ink-soft">
          No answers yet. Each question’s share of correct answers appears here as people answer.
        </p>
      )}
    </section>
  );
}
