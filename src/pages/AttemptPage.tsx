import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, errorStatus, useAttemptSheetQuery, type AttemptSheet } from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { duration, endedInWords } from '../lib/format';
import { PenMark } from '../ui/PenMark';

const LETTERS = 'ABCDEFGHIJ';
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * One participant's sheet as the organizer sees it: their filled bubbles or typed line, the key
 * ticked in red pen, and the grade per question. For "but I chose B" conversations.
 */
export function AttemptPage() {
  const { id = '', attemptId = '' } = useParams();
  // The sheet id is checked by the server (400 → not found), the quiz id here like QuizPage.
  const valid = UUID.test(id) && attemptId !== '';
  const args = { quizId: id, attemptId };
  // While they are still answering, follow along like the results table does.
  const answering = api.endpoints.attemptSheet.useQueryState(args, { skip: !valid }).data?.attempt.inProgress;
  const { data, error, isLoading } = useAttemptSheetQuery(args, {
    skip: !valid,
    pollingInterval: answering ? 5000 : 0,
    skipPollingIfUnfocused: true,
  });
  const back = (
    <Link to={`/quizzes/${id}`} className="btn btn-secondary">
      Back to results
    </Link>
  );

  if (!valid || errorStatus(error) === 404 || errorStatus(error) === 400) {
    return (
      <PageSheet title="Sheet not found">
        <div className="px-5 py-8 sm:px-8">
          <p className="mb-5 text-graphite-soft">
            The owner may have removed it, or the quiz belongs to another company.
          </p>
          {back}
        </div>
      </PageSheet>
    );
  }
  if (error && !data) {
    return (
      <p role="alert" className="notice" data-tone="error">
        {errorMessage(error)}
      </p>
    );
  }
  if (isLoading || !data) return <p className="text-graphite-soft">Loading the sheet…</p>;

  const { attempt, quiz } = data;
  return (
    <PageSheet
      title={`${attempt.participantName}’s sheet`}
      meta={
        <>
          {quiz.title} ·{' '}
          {attempt.inProgress
            ? `still answering, ${duration(attempt.durationSeconds)} so far`
            : `${endedInWords(attempt.endedBy).toLowerCase()} after ${duration(attempt.durationSeconds)}`}
        </>
      }
      actions={back}
    >
      <dl
        className={`grid gap-px border-b border-form-line bg-form-line ${
          attempt.passed === null ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
        }`}
      >
        {[
          ['Score', `${attempt.score} of ${attempt.maxScore}`],
          ['Right', `${attempt.correctCount} of ${data.questions.length}`],
          ['Place', String(attempt.rank)],
          ...(attempt.passed === null ? [] : [['Result', attempt.passed ? 'Passed' : 'Not passed']]),
        ].map(([label, value]) => (
          <div key={label} className="bg-sheet px-5 py-3 sm:px-8">
            <dt className="label">{label}</dt>
            <dd className="condensed tabular text-[1.75rem] font-semibold leading-tight">{value}</dd>
          </div>
        ))}
      </dl>
      {error ? (
        <p role="status" className="notice rounded-none px-5 py-2.5 text-sm sm:px-8">
          Could not refresh this sheet: {errorMessage(error)} This is the last version received.
        </p>
      ) : null}
      <ol aria-label="Answers">
        {data.questions.map((question) => (
          <AnswerRow key={question.id} question={question} answering={attempt.inProgress} />
        ))}
      </ol>
    </PageSheet>
  );
}

function AnswerRow({
  question,
  answering,
}: {
  question: AttemptSheet['questions'][number];
  /** The sheet is still open: a missing answer may yet come, so it is not graded blank. */
  answering: boolean;
}) {
  return (
    <li className="grid grid-cols-[2.75rem_1fr] border-t border-form-line first:border-t-0 sm:grid-cols-[3.5rem_1fr]">
      <span className="condensed tabular pt-5 text-center text-lg font-semibold text-form">
        {question.position}
      </span>
      <div className="min-w-0 py-5 pr-5 sm:pr-8">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <h2 className="max-w-[60ch] text-[1.1875rem] leading-snug">{question.prompt}</h2>
          <Grade mark={question.mark} points={question.pointsAwarded} answering={answering} />
        </div>
        {question.type === 'text' ? (
          <div className="mt-3 grid gap-1">
            <p className="input max-w-md min-h-11 content-center">
              {question.typed ?? <span className="text-graphite-soft">Nothing typed</span>}
            </p>
            <p className="text-sm text-graphite-soft">
              Accepted: <span className="text-graphite">{question.accepted.join(' / ')}</span>
            </p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-1">
            {question.options.map((option, index) => (
              <li key={index} className="flex items-center gap-3 px-2 py-1">
                <span
                  className="bubble"
                  data-marked={option.chosen || undefined}
                  data-shape={question.type === 'multiple' ? 'square' : undefined}
                  aria-hidden="true"
                >
                  <span>{LETTERS[index]}</span>
                </span>
                <span className="min-w-0">
                  {option.text}
                  <span className="sr-only">
                    {option.chosen ? ', marked' : ''}
                    {option.correct ? ', correct answer' : ''}
                  </span>
                </span>
                {option.correct ? <PenMark kind="tick" className="h-6 w-6 flex-none" /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** The grade in red pen, as on the participant's own sheet. */
function Grade({ mark, points, answering }: { mark: boolean | null; points: number; answering: boolean }) {
  if (mark === null && answering) {
    return <span className="text-sm text-graphite-soft">Not answered yet</span>;
  }
  if (mark === null) {
    return (
      <span className="flex items-center gap-1.5">
        <PenMark kind="cross" label="No answer" className="h-8 w-8" />
        <span className="pen text-[1.75rem]" aria-hidden="true">
          blank
        </span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <PenMark kind={mark ? 'tick' : 'cross'} label={mark ? 'Correct' : 'Wrong'} className="h-9 w-9" />
      <span className="pen text-[2rem]" aria-hidden="true">
        {mark ? `+${points}` : '0'}
      </span>
    </span>
  );
}
