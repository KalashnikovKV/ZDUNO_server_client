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
  type QuizResults,
} from '../api/api';
import { duration, endedInWords, plural, repeatSheet } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AnswerTally } from './AnswerTally';
import { CellScale } from '../ui/CellScale';
import { Dot } from '../ui/Dot';
import { Figures } from '../ui/Figures';

/** Up to this many questions the table has a column per question; a longer quiz gets a strip. */
const COLUMNS_UP_TO = 12;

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
  const roomy = useMediaQuery('(min-width: 72rem)', false);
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
  const columns = roomy && data.questions.length <= COLUMNS_UP_TO ? data.questions : null;
  const hardest = hardestOf(data.questions);
  const anyAnswers = data.questions.some((question) => question.correctPercent !== null);
  return (
    <div className="results-print grid grid-cols-[minmax(0,1fr)] gap-10">
      <section aria-labelledby="results-title">
        <div className="print-only print-title">
          <p className="print-title-name">{data.quiz.title}</p>
          <p>
            Results{data.quiz.accessCode ? `, code ${data.quiz.accessCode}` : ''}, printed{' '}
            {new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date())}
          </p>
        </div>
        <header className="flex flex-wrap items-end justify-between gap-3 pb-4 pt-6">
          <div>
            <h2 id="results-title" className="text-heading">
              {summary.participants
                ? `${summary.finished} of ${summary.participants} handed in${
                    summary.averagePercent === null ? '' : `, ${summary.averagePercent}% on average`
                  }`
                : 'Results'}
            </h2>
            <p className="no-print text-ink-soft">
              {live ? 'Updates every few seconds while the quiz is live.' : 'Final: the quiz is closed.'}
            </p>
            {summary.erased > 0 ? (
              <p>
                {plural(summary.erased, 'sheet was', 'sheets were')} deleted by participants and{' '}
                {summary.erased === 1 ? 'is' : 'are'} not counted below.
              </p>
            ) : null}
          </div>
          <div className="no-print -mx-3 flex flex-wrap gap-1">
            <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
              Print results
            </button>
            <button
              type="button"
              className="btn btn-quiet"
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
          <p role="alert" className="notice no-print mt-4" data-tone="error">
            {errorStatus(downloading.error) === 429
              ? 'The CSV can be downloaded 10 times a minute. Wait a minute, then download it again.'
              : `The CSV did not download. ${errorMessage(downloading.error)}`}
          </p>
        ) : null}

        {error ? (
          <p role="status" className="notice rounded-none py-2.5 text-small">
            Could not refresh the results: {errorMessage(error)} These are the last ones received.
          </p>
        ) : null}

        {summary.finished ? (
          <Figures
            className="mt-4"
            figures={[
              {
                label: 'Best score',
                value: summary.bestScore === null ? '—' : `${summary.bestScore} of ${data.quiz.maxScore}`,
              },
              ...(summary.passed === null
                ? []
                : [
                    {
                      label: `Passed (${data.quiz.passPercent ?? 0}%)`,
                      value: `${summary.passed} of ${summary.finished}`,
                    },
                  ]),
            ]}
          />
        ) : null}

        {data.attempts.length === 0 ? (
          <p className="py-6 text-ink-soft">
            {live
              ? 'Nobody has joined yet. Share the code or open the presenter screen; people appear here as they join.'
              : 'Nobody took this quiz.'}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left">
              <caption className="sr-only">Participants ranked by score, then by time</caption>
              <thead>
                <tr className="table-head border-b border-line">
                  <th scope="col" className="w-14 text-right sm:pl-5!">
                    Place
                  </th>
                  <th scope="col">Name</th>
                  {idColumn ? (
                    <th scope="col" className="hidden lg:table-cell">
                      {idColumn}
                    </th>
                  ) : null}
                  <th scope="col" className="text-right">
                    Score
                  </th>
                  {columns ? (
                    columns.map((question) => (
                      <th
                        key={question.id}
                        scope="col"
                        title={question.prompt}
                        className={`min-w-11 px-1! text-center ${question.id === hardest?.id ? 'rounded-t-xl bg-highlight text-ink' : ''}`}
                      >
                        <span className="sr-only">Question </span>
                        {question.position}
                      </th>
                    ))
                  ) : (
                    <th scope="col" className="hidden min-[72rem]:table-cell">
                      Answers
                    </th>
                  )}
                  <th scope="col" className="hidden text-right sm:table-cell">
                    Time
                  </th>
                  <th scope="col" className={`hidden md:table-cell ${owner ? '' : 'pr-5!'}`}>
                    Sheet
                  </th>
                  {owner && wide ? (
                    <th scope="col" className="no-print sm:pr-6!">
                      <span className="sr-only">Remove</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {data.attempts.map((row) => (
                  <ResultRow
                    key={row.id}
                    row={row}
                    quizId={quizId}
                    idLabel={idColumn}
                    owner={owner}
                    wide={wide}
                    columns={columns !== null}
                    hardest={hardest ? hardest.position - 1 : -1}
                    onRemove={askToRemove}
                  />
                ))}
              </tbody>
              {columns && anyAnswers ? (
                <tfoot>
                  <tr className="border-t-2 border-ink [&>td]:py-2.5">
                    <td />
                    <th scope="row" colSpan={idColumn ? 3 : 2} className="px-3 font-medium">
                      Correct answers
                    </th>
                    {columns.map((question) => (
                      <td
                        key={question.id}
                        className={`tabular text-center text-small font-semibold ${question.id === hardest?.id ? 'rounded-b-xl bg-highlight' : ''}`}
                      >
                        {question.answered ? `${question.correct}/${question.answered}` : '—'}
                      </td>
                    ))}
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              ) : null}
            </table>
            <p className="no-print mt-4 hidden flex-wrap gap-x-6 gap-y-1 text-small text-ink-soft min-[72rem]:flex">
              <span className="inline-flex items-center gap-2">
                <Dot mark small /> Correct
              </span>
              <span className="inline-flex items-center gap-2">
                <Dot mark={false} small /> Not correct
              </span>
              <span className="inline-flex items-center gap-2">
                <Dot mark={null} small /> No answer
              </span>
            </p>
          </div>
        )}
      </section>

      {data.questions.length && data.attempts.length ? (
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
              {hardestFirst(data.questions).map((question) => (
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

type ResultQuestion = QuizResults['questions'][number];

/** The lowest share of correct answers first; questions nobody has answered yet go last. */
const hardestFirst = (questions: ResultQuestion[]) =>
  [...questions].sort(
    (a, b) => (a.correctPercent ?? 101) - (b.correctPercent ?? 101) || a.position - b.position,
  );

/** The question to explain again: the lowest share, if anybody got it wrong at all. */
function hardestOf(questions: ResultQuestion[]) {
  const first = hardestFirst(questions)[0];
  return first && first.correctPercent !== null && first.correctPercent < 100 ? first : undefined;
}

/** One ranked sheet. Memoised: a poll returns the same row objects for sheets that did not change. */
const ResultRow = memo(function ResultRow({
  row,
  quizId,
  idLabel,
  owner,
  wide,
  columns,
  hardest,
  onRemove,
}: {
  row: AttemptResult;
  quizId: string;
  /** Shown as a column on wide screens, under the name below that. */
  idLabel: string | null;
  owner: boolean;
  /** At least 40rem: Remove has a column of its own, otherwise it sits under the name. */
  wide: boolean;
  /** A cell per question instead of one strip. */
  columns: boolean;
  /** The index of the question to look at first, or -1. */
  hardest: number;
  onRemove: (row: AttemptResult) => void;
}) {
  const repeat = repeatSheet(row);
  return (
    <tr className="border-b border-line [&>td]:px-3 [&>td]:py-2.5">
      <td className="pl-3! sm:pl-5!">
        <span className="tabular text-lg font-semibold">{row.rank}</span>
      </td>
      {/* The name gives way first as columns join with the width, so the table never outgrows the sheet. */}
      <td className="font-medium break-normal hyphens-none sm:max-w-[12rem] sm:truncate md:max-w-[14rem] lg:max-w-[16rem]">
        <Link
          to={`/quizzes/${quizId}/sheets/${row.id}`}
          aria-label={`Open ${row.participantName}’s sheet`}
          className="text-ink underline decoration-line underline-offset-4 hover:decoration-edge pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
        >
          <bdi>{row.participantName}</bdi>
        </Link>
        {/* Until there is room for an ID column (lg), the ID goes under the name, its label only
            spoken; a long ID such as an email wraps anywhere instead of widening the table. */}
        {idLabel && row.participantId ? (
          <span className="block text-xs font-normal text-ink-soft [overflow-wrap:anywhere] lg:hidden">
            <span className="sr-only">{idLabel}: </span>
            <bdi>{row.participantId}</bdi>
          </span>
        ) : null}
        {/* The same person again (by ID, or else by name): a second try is worth a look. */}
        {repeat ? (
          <span className="block text-xs font-normal whitespace-nowrap text-ink">{repeat}</span>
        ) : null}
        {/* Until their columns have room, the status (below md) and the time (below sm) sit under the name. */}
        <span
          className={`block text-xs md:hidden ${row.inProgress ? 'text-ink' : 'font-normal text-ink-soft'}`}
        >
          {row.inProgress ? 'Answering' : endedInWords(row.endedBy)}
          <span className="font-normal text-ink-soft sm:hidden">, {duration(row.durationSeconds)}</span>
        </span>
        {owner && !wide ? (
          <button
            type="button"
            className="btn btn-quiet no-print -ml-3 text-small pointer-coarse:min-h-11"
            aria-label={`Remove ${row.participantName}’s sheet`}
            onClick={() => onRemove(row)}
          >
            Remove
          </button>
        ) : null}
      </td>
      {idLabel ? (
        <td
          className="hidden max-w-[12rem] truncate text-small lg:table-cell"
          title={row.participantId ?? undefined}
        >
          {row.participantId ? <bdi>{row.participantId}</bdi> : <span className="text-ink-soft">—</span>}
        </td>
      ) : null}
      <td className="tabular whitespace-nowrap text-right text-lg font-semibold">
        {row.score}
        <span className="text-small font-normal text-ink-soft"> / {row.maxScore}</span>
        {row.passed === null ? null : (
          <span className={`block text-xs font-semibold ${row.passed ? 'text-correct' : 'text-ink-soft'}`}>
            {row.passed ? 'passed' : 'not passed'}
          </span>
        )}
      </td>
      {columns ? (
        row.marks.map((mark, index) => (
          <td key={index} className={`px-1! text-center ${index === hardest ? 'bg-highlight' : ''}`}>
            <Dot mark={mark} spoken />
          </td>
        ))
      ) : (
        <td className="hidden min-[72rem]:table-cell">
          <MarkStrip marks={row.marks} />
        </td>
      )}
      <td className="tabular hidden whitespace-nowrap text-right text-small sm:table-cell">
        {duration(row.durationSeconds)}
      </td>
      <td className={`hidden text-small md:table-cell ${owner ? '' : 'pr-5!'}`}>
        {row.inProgress ? (
          <span className="font-medium text-ink">Answering</span>
        ) : (
          <span className="text-ink-soft">{endedInWords(row.endedBy)}</span>
        )}
      </td>
      {owner && wide ? (
        <td className="no-print py-1! text-right sm:pr-6!">
          <button
            type="button"
            className="btn btn-quiet text-base"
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

/** One small bubble per question. */
const MarkStrip = memo(function MarkStrip({ marks }: { marks: AttemptResult['marks'] }) {
  const right = marks.filter((m) => m === true).length;
  const wrong = marks.filter((m) => m === false).length;
  return (
    <span
      className="flex flex-wrap gap-1"
      role="img"
      aria-label={`${right} correct, ${wrong} not correct, ${marks.length - right - wrong} blank`}
    >
      {marks.map((mark, index) => (
        <Dot key={index} mark={mark} small />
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
