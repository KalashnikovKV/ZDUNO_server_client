import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, errorStatus, useAttemptSheetQuery, type AttemptSheet } from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { duration, endedInWords, repeatSheet } from '../lib/format';
import { PenBracket, PenMark, PenUnderline } from '../ui/PenMark';

const LETTERS = 'ABCDEFGHIJ';
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * One participant's sheet as the organizer sees it, checked like a paper test: question numbers
 * behind a margin rule, a tick or cross in the margin, a bracket beside a wrong answer, the key
 * underlined in red pen, and the total signed off at the bottom. For "but I chose B" conversations.
 * Every pen mark is decorative (aria-hidden); its meaning is in text for screen readers.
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
  const repeat = repeatSheet(attempt);
  return (
    <PageSheet
      title={`${attempt.participantName}’s sheet`}
      meta={
        <>
          <p>
            {quiz.title} ·{' '}
            {attempt.inProgress
              ? `still answering, ${duration(attempt.durationSeconds)} so far`
              : `${endedInWords(attempt.endedBy).toLowerCase()} after ${duration(attempt.durationSeconds)}`}
          </p>
          {attempt.participantId || repeat ? (
            <p>
              {attempt.participantId ? (
                <>
                  {quiz.participantIdLabel ?? 'ID'}:{' '}
                  <bdi className="font-medium text-graphite">{attempt.participantId}</bdi>
                </>
              ) : null}
              {attempt.participantId && repeat ? ' · ' : null}
              {repeat ? `${repeat} by this person` : null}
            </p>
          ) : null}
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
          ['Correct', `${attempt.correctCount} of ${data.questions.length}`],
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
      <div className="sheet-gutter">
        <ol aria-label="Answers">
          {data.questions.map((question) => (
            <AnswerRow key={question.id} question={question} answering={attempt.inProgress} />
          ))}
        </ol>
        <SignOff attempt={attempt} />
      </div>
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
  const wrong = question.mark === false;
  // A wrong answer gets a bracket in pen beside it; there is nothing to bracket on a blank one.
  const answerClass = wrong ? 'mark-bracketed' : '';
  const bracket = wrong ? <PenBracket className="pen-bracket" /> : null;
  return (
    <li className="grid grid-cols-[2.75rem_1fr] border-t border-form-line first:border-t-0 sm:grid-cols-[3.5rem_1fr]">
      <div className="flex flex-col items-center gap-1.5 pt-5">
        <span className="condensed tabular text-lg font-semibold text-form" aria-hidden="true">
          {`${String(question.position).padStart(2, '0')}.`}
        </span>
        <span className="sr-only">Question {question.position}</span>
        <MarginMark mark={question.mark} answering={answering} />
      </div>
      <div className="min-w-0 py-5 pr-5 pl-4 sm:pr-8 sm:pl-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <h2 className="max-w-[60ch] text-[1.1875rem] leading-snug">{question.prompt}</h2>
          <Grade mark={question.mark} points={question.pointsAwarded} answering={answering} />
        </div>
        {question.type === 'text' ? (
          <div className="mt-3 grid gap-1">
            <div className={answerClass}>
              {bracket}
              <p className="input max-w-md min-h-11 content-center">
                {question.typed ?? <span className="text-graphite-soft">Nothing typed</span>}
              </p>
            </div>
            <p className="text-sm text-graphite-soft">
              Accepted:{' '}
              <span className="mark-underlined text-graphite">
                {question.accepted.join(' / ')}
                <PenUnderline className="pen-underline" />
              </span>
            </p>
          </div>
        ) : (
          <div className={`mt-3 ${answerClass}`}>
            {bracket}
            <ul className="grid gap-1">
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
                  <span className={`min-w-0 ${option.correct ? 'mark-underlined' : ''}`}>
                    {option.text}
                    <span className="sr-only">
                      {option.chosen ? ', marked' : ''}
                      {option.correct ? ', correct answer' : ''}
                    </span>
                    {option.correct ? <PenUnderline className="pen-underline" /> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  );
}

/** The tick or cross in the margin under the question number. Decorative: Grade says it in text. */
function MarginMark({ mark, answering }: { mark: boolean | null; answering: boolean }) {
  if (mark === null && answering) return null;
  return <PenMark kind={mark ? 'tick' : 'cross'} className="h-7 w-7" />;
}

/** The points in red pen beside the prompt; the verdict itself is spoken, the pen is not. */
function Grade({ mark, points, answering }: { mark: boolean | null; points: number; answering: boolean }) {
  if (mark === null && answering) {
    return <span className="text-sm text-graphite-soft">Not answered yet</span>;
  }
  const [verdict, pen] =
    mark === null
      ? ['No answer', 'blank']
      : mark
        ? [`Correct, ${points} ${points === 1 ? 'point' : 'points'}`, `+${points}`]
        : ['Wrong, 0 points', '0'];
  return (
    <span>
      <span className="pen text-[2rem]" aria-hidden="true">
        {pen}
      </span>
      <span className="sr-only">{verdict}</span>
    </span>
  );
}

/**
 * The grader's sign-off at the foot of the sheet: the total in pen on the signature line, with
 * the result beside it. An open sheet is not signed yet.
 */
function SignOff({ attempt }: { attempt: AttemptSheet['attempt'] }) {
  return (
    <footer className="grid grid-cols-[2.75rem_1fr] border-t border-form-line sm:grid-cols-[3.5rem_1fr]">
      <div className="col-start-2 px-4 pt-6 pb-8 sm:px-5">
        {attempt.inProgress ? (
          <p className="text-graphite-soft">Not checked yet: the sheet is still being answered.</p>
        ) : (
          <>
            <p className="flex flex-wrap items-end gap-x-5 gap-y-2">
              <span className="sign-line">
                <span className="pen text-[2.25rem]" aria-hidden="true">
                  {attempt.score}/{attempt.maxScore}
                </span>
              </span>
              {attempt.passed === null ? null : (
                <span className="pen text-[1.75rem]" aria-hidden="true">
                  {attempt.passed ? 'passed' : 'not passed'}
                </span>
              )}
              <span className="sr-only">
                Total: {attempt.score} of {attempt.maxScore} points
                {attempt.passed === null ? '' : attempt.passed ? ', passed' : ', not passed'}.
              </span>
            </p>
            <p className="label mt-1.5">Total, checked against the key</p>
          </>
        )}
      </div>
    </footer>
  );
}
