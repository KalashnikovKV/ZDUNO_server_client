import { memo, useCallback, useState } from 'react';
import { Loading } from '../ui/Loading';
import { Link } from 'react-router-dom';
import {
  errorMessage,
  useMeQuery,
  useRemoveAttemptMutation,
  useResultsQuery,
  type AttemptResult,
} from '../api/api';
import { duration, endedInWords } from '../lib/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AnswerTally } from './AnswerTally';
import { PenMark } from '../ui/PenMark';

/** Live results: summary, ranked sheets with per-question marks, and how each question went. */
export function Results({ quizId, live }: { quizId: string; live: boolean }) {
  const { data, error, isLoading } = useResultsQuery(quizId, {
    pollingInterval: live ? 5000 : 0,
    skipPollingIfUnfocused: true,
  });
  // Only the owner removes sheets (the API checks it too), like deleting a quiz with results.
  const owner = useMeQuery().data?.user.role === 'owner';
  const [toRemove, setToRemove] = useState<AttemptResult | null>(null);
  const [removeAttempt, removing] = useRemoveAttemptMutation();
  const resetRemoving = removing.reset;
  const askToRemove = useCallback(
    (row: AttemptResult) => {
      resetRemoving();
      setToRemove(row);
    },
    [resetRemoving],
  );

  // A failed poll keeps the last results on screen: only a first load that fails has nothing to show.
  if (error && !data) {
    return (
      <p role="alert" className="notice" data-tone="error">
        {errorMessage(error)}
      </p>
    );
  }
  if (isLoading || !data) return <Loading />;

  const { summary } = data;
  const tiles: [string, string][] = [
    ['Joined', String(summary.participants)],
    ['Handed in', String(summary.finished)],
    ['Average', summary.averagePercent === null ? '—' : `${summary.averagePercent}%`],
    ['Best score', summary.bestScore === null ? '—' : `${summary.bestScore} of ${data.quiz.maxScore}`],
    ...(summary.passed === null
      ? []
      : ([
          [
            `Passed (${data.quiz.passPercent ?? 0}%)`,
            // "0 of 0" before anyone handed in says nothing.
            summary.finished ? `${summary.passed} of ${summary.finished}` : '—',
          ],
        ] as [string, string][])),
  ];
  // Nobody has answered anything yet: one sentence instead of a "no answers" line per question.
  const anyAnswers = data.questions.some((question) => question.correctPercent !== null);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section className="sheet" aria-labelledby="results-title">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
          <div>
            <h2 id="results-title" className="text-[1.75rem]">
              Results
            </h2>
            <p className="text-graphite-soft">
              {live ? 'Updates every few seconds while the quiz is live.' : 'Final: the quiz is closed.'}
            </p>
          </div>
          <a className="btn btn-secondary" href={`/api/quizzes/${quizId}/results.csv`} download>
            Download CSV
          </a>
        </header>

        {error ? (
          <p role="status" className="notice rounded-none px-5 py-2.5 text-sm sm:px-8">
            Could not refresh the results: {errorMessage(error)} These are the last ones received.
          </p>
        ) : null}

        <dl
          className={`grid grid-cols-2 gap-px border-b border-form-line bg-form-line ${
            summary.passed === null ? 'sm:grid-cols-4' : 'sm:grid-cols-5'
          }`}
        >
          {tiles.map(([label, value], index) => (
            <div
              key={label}
              // Two tiles a row on a phone: an odd last one takes the whole row, so no empty
              // tile is left showing the grid's line colour.
              className={`bg-sheet px-5 py-3 sm:px-8 ${
                index === tiles.length - 1 && tiles.length % 2 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <dt className="label">{label}</dt>
              <dd className="condensed tabular text-[1.75rem] font-semibold leading-tight">{value}</dd>
            </div>
          ))}
        </dl>

        {data.attempts.length === 0 ? (
          <div className="px-5 py-10 sm:px-8">
            <div className="blank-rows" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <h3 className="text-xl">No sheets handed in.</h3>
            <p className="text-graphite-soft">
              {live
                ? 'Share the code or open the presenter screen; sheets appear here as people join.'
                : 'Nobody took this quiz.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <caption className="sr-only">Participants ranked by score, then by time</caption>
              <thead>
                <tr className="table-head border-b border-form-line">
                  <th scope="col" className="w-12 pl-5! text-right sm:pl-8!">
                    Place
                  </th>
                  <th scope="col">Name</th>
                  <th scope="col" className="text-right">
                    Score
                  </th>
                  <th scope="col" className="hidden md:table-cell">
                    Answers
                  </th>
                  <th scope="col" className="text-right">
                    Time
                  </th>
                  <th scope="col" className={`hidden sm:table-cell ${owner ? '' : 'pr-5! sm:pr-8!'}`}>
                    Sheet
                  </th>
                  {owner ? (
                    <th scope="col" className="pr-3! sm:pr-6!">
                      <span className="sr-only">Remove</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="band-rows">
                {data.attempts.map((row) => (
                  <ResultRow key={row.id} row={row} quizId={quizId} owner={owner} onRemove={askToRemove} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.questions.length ? (
        <section className="sheet" aria-labelledby="items-title">
          <header className="border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
            <h2 id="items-title" className="text-[1.75rem]">
              Question by question
            </h2>
            <p className="text-graphite-soft">
              Share of right answers among those who answered. Low bars show what to explain again; open a
              question to see what people chose.
            </p>
          </header>
          {anyAnswers ? (
            <ol className="grid gap-4 px-5 py-6 sm:px-8">
              {data.questions.map((question) => (
                <li
                  key={question.id}
                  className="grid grid-cols-[2rem_1fr] gap-x-2 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(10rem,18rem)] sm:items-center sm:gap-x-4"
                >
                  <span className="condensed tabular text-lg font-semibold text-form">
                    {question.position}
                  </span>
                  <p className="min-w-0 leading-snug">{question.prompt}</p>
                  <div className="col-start-2 mt-1.5 sm:col-start-3 sm:mt-0">
                    <div
                      className="h-3 overflow-hidden rounded-[2px] bg-form-tint"
                      role="img"
                      aria-label={
                        question.correctPercent === null
                          ? 'No answers yet'
                          : `${question.correctPercent}% right of ${question.answered} answers`
                      }
                    >
                      <div className="h-full bg-form" style={{ width: `${question.correctPercent ?? 0}%` }} />
                    </div>
                    <p className="mt-0.5 text-sm text-graphite-soft" aria-hidden="true">
                      {question.correctPercent === null
                        ? 'No answers yet'
                        : `${question.correctPercent}% right, ${question.correct} of ${question.answered}`}
                    </p>
                  </div>
                  <AnswerTally question={question} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="px-5 py-6 text-graphite-soft sm:px-8">
              No answers yet. Each question’s share of right answers appears here as sheets come in.
            </p>
          )}
        </section>
      ) : null}

      <ConfirmDialog
        open={toRemove !== null}
        title={`Remove ${toRemove?.participantName ?? ''}’s sheet?`}
        confirmLabel="Remove sheet"
        tone="danger"
        busy={removing.isLoading}
        error={removing.error ? errorMessage(removing.error) : undefined}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          if (!toRemove) return;
          void removeAttempt({ quizId, attemptId: toRemove.id })
            .unwrap()
            .then(() => setToRemove(null))
            .catch(() => undefined);
        }}
      >
        {toRemove?.inProgress ? 'They are still answering: their sheet stops working at once. ' : ''}
        The sheet leaves the ranking, the averages and the CSV. Use this for test runs and mistakes; it cannot
        be undone.
      </ConfirmDialog>
    </div>
  );
}

/** One ranked sheet. Memoised: a poll returns the same row objects for sheets that did not change. */
const ResultRow = memo(function ResultRow({
  row,
  quizId,
  owner,
  onRemove,
}: {
  row: AttemptResult;
  quizId: string;
  owner: boolean;
  onRemove: (row: AttemptResult) => void;
}) {
  return (
    <tr className="border-b border-form-line/60 [&>td]:px-3 [&>td]:py-2.5">
      <td className="condensed tabular pl-5! text-right text-lg font-semibold sm:pl-8!">{row.rank}</td>
      <td className="font-medium break-normal hyphens-none sm:max-w-[16rem] sm:truncate">
        <Link
          to={`/quizzes/${quizId}/sheets/${row.id}`}
          aria-label={`Open ${row.participantName}’s sheet`}
          className="text-graphite underline decoration-form-line underline-offset-4 hover:decoration-form pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          <bdi>{row.participantName}</bdi>
        </Link>
        {/* On a phone the status column is hidden; the status moves under the name. */}
        <span
          className={`block text-xs sm:hidden ${row.inProgress ? 'text-form-strong' : 'font-normal text-graphite-soft'}`}
        >
          {row.inProgress ? 'Answering' : endedInWords(row.endedBy)}
        </span>
      </td>
      <td className="condensed tabular whitespace-nowrap text-right text-lg font-semibold">
        {row.score}
        <span className="text-sm font-normal text-graphite-soft"> / {row.maxScore}</span>
        {row.passed === null ? null : (
          <span
            className={`block font-sans text-xs font-semibold [font-stretch:normal] ${
              row.passed ? 'text-form-strong' : 'text-graphite-soft'
            }`}
          >
            {row.passed ? 'passed' : 'not passed'}
          </span>
        )}
      </td>
      <td className="hidden md:table-cell">
        <MarkStrip marks={row.marks} />
      </td>
      <td className="tabular whitespace-nowrap text-right text-sm">{duration(row.durationSeconds)}</td>
      <td className={`hidden text-sm sm:table-cell ${owner ? '' : 'pr-5! sm:pr-8!'}`}>
        {row.inProgress ? (
          <span className="font-medium text-form-strong">Answering</span>
        ) : (
          <span className="text-graphite-soft">{endedInWords(row.endedBy)}</span>
        )}
      </td>
      {owner ? (
        <td className="py-1! pr-3! text-right sm:pr-6!">
          <button
            type="button"
            className="btn btn-quiet min-h-9 px-2 text-base font-medium text-graphite-soft"
            aria-label={`Remove ${row.participantName}’s sheet`}
            onClick={() => onRemove(row)}
          >
            Remove
          </button>
        </td>
      ) : null}
    </tr>
  );
});

/** One small box per question: filled = right, red-pen cross = wrong, empty = no answer. */
const MarkStrip = memo(function MarkStrip({ marks }: { marks: AttemptResult['marks'] }) {
  const right = marks.filter((m) => m === true).length;
  const wrong = marks.filter((m) => m === false).length;
  return (
    <span
      className="flex flex-wrap gap-1"
      role="img"
      aria-label={`${right} right, ${wrong} wrong, ${marks.length - right - wrong} blank`}
    >
      {marks.map((mark, index) => (
        <span
          key={index}
          className={`grid h-4 w-4 place-items-center rounded-[2px] border-[1.5px] ${
            mark === true
              ? 'border-graphite bg-graphite'
              : mark === false
                ? 'border-pen/70'
                : 'border-form-line'
          }`}
        >
          {mark === false ? <PenMark kind="cross" className="h-3.5 w-3.5 [&_path]:[animation:none]" /> : null}
        </span>
      ))}
    </span>
  );
});
