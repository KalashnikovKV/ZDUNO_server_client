import { useCallback, useState } from 'react';
import {
  useDownloadResultsMutation,
  useMeQuery,
  useRemoveAttemptMutation,
  useResultsQuery,
} from '../api/api';
import { errorMessage, errorStatus } from '../api/errors';
import type { AttemptResult } from '../api/types';
import { saveFile } from '../lib/download';
import { plural } from '../lib/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Figures } from '../ui/Figures';
import { Loading } from '../ui/Loading';
import { HardestQuestions } from './HardestQuestions';
import { ResultsTable } from './ResultsTable';

/** Live results: summary, ranked sheets with per-question marks, and how each question went. */
export function Results({ quizId, live }: { quizId: string; live: boolean }) {
  const { data, error, isLoading } = useResultsQuery(quizId, {
    pollingInterval: live ? 5000 : 0,
    skipPollingIfUnfocused: true,
  });
  const owner = useMeQuery().data?.user.role === 'owner';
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
    return <ErrorNotice>{errorMessage(error)}</ErrorNotice>;
  }
  if (isLoading || !data) return <Loading />;

  const { summary } = data;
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
          <ErrorNotice className="no-print mt-4">
            {errorStatus(downloading.error) === 429
              ? 'The CSV can be downloaded 10 times a minute. Wait a minute, then download it again.'
              : `The CSV did not download. ${errorMessage(downloading.error)}`}
          </ErrorNotice>
        ) : null}

        {error ? (
          <p role="status" className="notice rounded-none py-2.5 text-small">
            Could not refresh the results: {errorMessage(error)} These are the last ones received.
          </p>
        ) : null}

        {summary.full ? (
          <p role="status" className="notice no-print mt-4">
            This quiz has {summary.participants} sheets, the most one quiz can hold, so nobody new can join.
            Whoever has started can finish. To let more people in, duplicate the quiz and publish the copy.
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
          <ResultsTable results={data} quizId={quizId} owner={owner} onRemove={askToRemove} />
        )}
      </section>

      {data.questions.length && data.attempts.length ? <HardestQuestions questions={data.questions} /> : null}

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
