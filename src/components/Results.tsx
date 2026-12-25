import { memo, useCallback, useState } from 'react';
import { Loading } from '../ui/Loading';
import { Link } from 'react-router-dom';
import {
  errorMessage,
  errorStatus,
  useDownloadResultsMutation,
  useMeQuery,
  useRemoveAttemptMutation,
  useResultsQuery,
  type AttemptResult,
} from '../api/api';
import { duration, endedInWords, plural, repeatSheet } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AnswerTally } from './AnswerTally';
import { OfficeBox } from '../ui/OfficeBox';
import { CellScale } from '../ui/CellScale';
import { PenMark } from '../ui/PenMark';

/** Live results: summary, ranked sheets with per-question marks, and how each question went. */
export function Results({ quizId, live }: { quizId: string; live: boolean }) {
  const { data, error, isLoading } = useResultsQuery(quizId, {
    pollingInterval: live ? 5000 : 0,
    skipPollingIfUnfocused: true,
  });
  // Only the owner removes sheets (the API checks it too), like deleting a quiz with results.
  const owner = useMeQuery().data?.user.role === 'owner';
  // Below 40rem (Tailwind's sm) the table keeps only place, name and score; Remove moves under the
  // name. Chosen in code, not CSS, so the row has one Remove button, not a hidden second one.
  const wide = useMediaQuery('(min-width: 40rem)');
  const [toRemove, setToRemove] = useState<AttemptResult | null>(null);
  const [removeAttempt, removing] = useRemoveAttemptMutation();
  const [download, downloading] = useDownloadResultsMutation();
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
  // A column for the ID when the quiz asks for one, headed by the quiz's own label.
  const idColumn = data.quiz.participantIdLabel;
  // Nobody has answered anything yet: one sentence instead of a "no answers" line per question.
  const anyAnswers = data.questions.some((question) => question.correctPercent !== null);
  return (
    <div className="results-print grid grid-cols-[minmax(0,1fr)] gap-5">
      <section className="sheet" aria-labelledby="results-title">
        <div className="print-only print-title">
          <p className="print-title-name">{data.quiz.title}</p>
          <p>
            Results{data.quiz.accessCode ? ` · Code ${data.quiz.accessCode}` : ''} · Printed{' '}
            {new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date())}
          </p>
        </div>
        <header className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
          <div>
            <h2 id="results-title" className="text-[1.75rem]">
              Results
            </h2>
            <p className="text-graphite-soft">
              {live ? 'Updates every few seconds while the quiz is live.' : 'Final: the quiz is closed.'}
            </p>
            {data.summary.erased > 0 ? (
              <p className="text-graphite">
                {plural(data.summary.erased, 'sheet was', 'sheets were')} deleted by participants and{' '}
                {data.summary.erased === 1 ? 'is' : 'are'} not counted below.
              </p>
            ) : null}
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              Print results
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={downloading.isLoading}
              onClick={() => {
                void download(quizId)
                  .unwrap()
                  .then((file) => {
                    saveFile(file.csv, file.filename);
                    // The text has been handed to the browser: it need not stay in the store.
                    downloading.reset();
                  })
                  .catch(() => undefined);
              }}
            >
              {downloading.isLoading ? 'Preparing CSV…' : 'Download CSV'}
            </button>
          </div>
        </header>

        {downloading.error ? (
          <p role="alert" className="notice no-print mx-5 mt-4 sm:mx-8" data-tone="error">
            {errorStatus(downloading.error) === 429
              ? 'The CSV can be downloaded 10 times a minute. Wait a minute, then download it again.'
              : `The CSV did not download. ${errorMessage(downloading.error)}`}
          </p>
        ) : null}

        {error ? (
          <p role="status" className="notice rounded-none px-5 py-2.5 text-sm sm:px-8">
            Could not refresh the results: {errorMessage(error)} These are the last ones received.
          </p>
        ) : null}

        <div className="overflow-x-auto border-b border-form-line px-5 py-4 sm:px-8">
          <OfficeBox
            figures={[
              {
                label: 'Average',
                value: summary.averagePercent === null ? '—' : `${summary.averagePercent}%`,
                main: true,
              },
              { label: 'Joined', value: String(summary.participants) },
              { label: 'Handed in', value: String(summary.finished) },
              {
                label: 'Best score',
                value: summary.bestScore === null ? '—' : `${summary.bestScore} of ${data.quiz.maxScore}`,
              },
              ...(summary.passed === null
                ? []
                : [
                    {
                      label: `Passed (${data.quiz.passPercent ?? 0}%)`,
                      // "0 of 0" before anyone handed in says nothing.
                      value: summary.finished ? `${summary.passed} of ${summary.finished}` : '—',
                    },
                  ]),
            ]}
          />
        </div>

        {data.attempts.length === 0 ? (
          <div>
            {/* Blank rows of the ranking still to be filled in: a picture of what comes, not content. */}
            <div className="ghost-rows" aria-hidden="true">
              {[0, 1, 2].map((index) => (
                <div key={index}>
                  <span className="timing-mark" />
                  <span className="ghost-line" />
                  <span className="ghost-box" />
                </div>
              ))}
            </div>
            <p className="px-5 py-5 text-graphite-soft sm:px-8">
              {live
                ? 'No sheets yet. Share the code or open the presenter screen; sheets appear here as people join.'
                : 'No sheets: nobody took this quiz.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <caption className="sr-only">Participants ranked by score, then by time</caption>
              <thead>
                <tr className="table-head border-b border-form-line">
                  <th scope="col" className="w-14 pl-3! text-right sm:pl-5!">
                    Place
                  </th>
                  <th scope="col">Name</th>
                  {idColumn ? (
                    <th scope="col" className="hidden lg:table-cell">
                      {idColumn}
                    </th>
                  ) : null}
                  <th scope="col" className="text-right max-sm:pr-5!">
                    Score
                  </th>
                  <th scope="col" className="hidden lg:table-cell">
                    Answers
                  </th>
                  <th scope="col" className="hidden text-right sm:table-cell">
                    Time
                  </th>
                  <th scope="col" className={`hidden md:table-cell ${owner ? '' : 'pr-5! sm:pr-8!'}`}>
                    Sheet
                  </th>
                  {owner && wide ? (
                    <th scope="col" className="no-print pr-3! sm:pr-6!">
                      <span className="sr-only">Remove</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="band-rows">
                {data.attempts.map((row) => (
                  <ResultRow
                    key={row.id}
                    row={row}
                    quizId={quizId}
                    idLabel={idColumn}
                    owner={owner}
                    wide={wide}
                    onRemove={askToRemove}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data.questions.length ? (
        <section className="sheet no-print" aria-labelledby="items-title">
          <header className="border-b-2 border-graphite px-5 pb-4 pt-6 sm:px-8">
            <h2 id="items-title" className="text-[1.75rem]">
              Question by question
            </h2>
            <p className="text-graphite-soft">
              Share of correct answers among those who answered. Few filled cells show what to explain again;
              open a question to see what people chose.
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
                    <CellScale
                      percent={question.correctPercent}
                      label={
                        question.correctPercent === null
                          ? 'No answers yet'
                          : `${question.correctPercent}% correct of ${question.answered} answers`
                      }
                    />
                    <p className="mt-0.5 text-sm text-graphite-soft" aria-hidden="true">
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
            <p className="px-5 py-6 text-graphite-soft sm:px-8">
              No answers yet. Each question’s share of correct answers appears here as sheets come in.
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
  idLabel,
  owner,
  wide,
  onRemove,
}: {
  row: AttemptResult;
  quizId: string;
  /** Shown as a column on wide screens, under the name below that. */
  idLabel: string | null;
  owner: boolean;
  /** At least 40rem: Remove has a column of its own, otherwise it sits under the name. */
  wide: boolean;
  onRemove: (row: AttemptResult) => void;
}) {
  const repeat = repeatSheet(row);
  return (
    <tr className="border-b border-form-line/60 [&>td]:px-3 [&>td]:py-2.5">
      <td className="pl-3! sm:pl-5!">
        {/* Timing mark: tinted while answering, graphite once handed in. The same status is
            spelled out in the row, so the mark is for the eye. */}
        <span className="flex items-center justify-between gap-1.5">
          <span className="timing-mark" data-filled={row.inProgress ? undefined : ''} aria-hidden="true" />
          <span className="condensed tabular text-lg font-semibold">{row.rank}</span>
        </span>
      </td>
      {/* The name gives way first as columns join with the width, so the table never outgrows the sheet. */}
      <td className="font-medium break-normal hyphens-none sm:max-w-[12rem] sm:truncate md:max-w-[14rem] lg:max-w-[16rem]">
        <Link
          to={`/quizzes/${quizId}/sheets/${row.id}`}
          aria-label={`Open ${row.participantName}’s sheet`}
          className="text-graphite underline decoration-form-line underline-offset-4 hover:decoration-form pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          <bdi>{row.participantName}</bdi>
        </Link>
        {/* Until there is room for an ID column (lg), the ID goes under the name, its label only
            spoken; a long ID such as an email wraps anywhere instead of widening the table. */}
        {idLabel && row.participantId ? (
          <span className="block text-xs font-normal text-graphite-soft [overflow-wrap:anywhere] lg:hidden">
            <span className="sr-only">{idLabel}: </span>
            <bdi>{row.participantId}</bdi>
          </span>
        ) : null}
        {/* The same person again (by ID, or else by name): a second try is worth a look. */}
        {repeat ? (
          <span className="block text-xs font-normal whitespace-nowrap text-form-strong">{repeat}</span>
        ) : null}
        {/* Until their columns have room, the status (below md) and the time (below sm) sit under the name. */}
        <span
          className={`block text-xs md:hidden ${row.inProgress ? 'text-form-strong' : 'font-normal text-graphite-soft'}`}
        >
          {row.inProgress ? 'Answering' : endedInWords(row.endedBy)}
          <span className="font-normal text-graphite-soft sm:hidden"> · {duration(row.durationSeconds)}</span>
        </span>
        {owner && !wide ? (
          <button
            type="button"
            className="btn btn-quiet row-tool no-print -ml-2 mt-0.5 pointer-coarse:min-h-11"
            aria-label={`Remove ${row.participantName}’s sheet`}
            onClick={() => onRemove(row)}
          >
            Remove
          </button>
        ) : null}
      </td>
      {idLabel ? (
        <td
          className="hidden max-w-[12rem] truncate text-sm lg:table-cell"
          title={row.participantId ?? undefined}
        >
          {row.participantId ? <bdi>{row.participantId}</bdi> : <span className="text-graphite-soft">—</span>}
        </td>
      ) : null}
      <td className="condensed tabular whitespace-nowrap text-right text-lg font-semibold max-sm:pr-5!">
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
      <td className="hidden lg:table-cell">
        <MarkStrip marks={row.marks} />
      </td>
      <td className="tabular hidden whitespace-nowrap text-right text-sm sm:table-cell">
        {duration(row.durationSeconds)}
      </td>
      <td className={`hidden text-sm md:table-cell ${owner ? '' : 'pr-5! sm:pr-8!'}`}>
        {row.inProgress ? (
          <span className="font-medium text-form-strong">Answering</span>
        ) : (
          <span className="text-graphite-soft">{endedInWords(row.endedBy)}</span>
        )}
      </td>
      {owner && wide ? (
        <td className="no-print py-1! pr-3! text-right sm:pr-6!">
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
      className="pen-still flex flex-wrap gap-1"
      role="img"
      aria-label={`${right} correct, ${wrong} wrong, ${marks.length - right - wrong} blank`}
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
          {mark === false ? <PenMark kind="cross" className="h-3.5 w-3.5" /> : null}
        </span>
      ))}
    </span>
  );
});

/**
 * Hands a downloaded text to the browser as a file. The object URL is freed once the download has
 * surely started: some browsers still read it after click() returns.
 */
function saveFile(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
