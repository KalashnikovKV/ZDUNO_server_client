import { Link, useParams } from 'react-router-dom';
import { api, errorMessage, errorStatus, useAttemptSheetQuery, type AttemptSheet } from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { duration, endedInWords, repeatSheet } from '../lib/format';
import { Figures } from '../ui/Figures';
import { Mark } from '../ui/Mark';

const LETTERS = 'ABCDEFGHIJ';
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * One participant's sheet as the organizer sees it: each question with the server's mark, what
 * they answered, and the correct answer beside it. For "but I chose B" conversations. The marks
 * are decorative (aria-hidden); their meaning is in text for screen readers.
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
    <Link to={`/quizzes/${id}`} className="btn btn-secondary no-print">
      Back to results
    </Link>
  );

  if (!valid || errorStatus(error) === 404 || errorStatus(error) === 400) {
    return (
      <PageSheet title="Sheet not found">
        <div className="py-8">
          <p className="mb-5 text-ink-soft">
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
  if (isLoading || !data) return <p className="text-ink-soft">Loading the sheet…</p>;

  const { attempt, quiz } = data;
  const repeat = repeatSheet(attempt);
  return (
    <PageSheet
      title={`${attempt.participantName}’s sheet`}
      meta={
        <>
          <p>
            {quiz.title},{' '}
            {attempt.inProgress
              ? `still answering, ${duration(attempt.durationSeconds)} so far`
              : `${endedInWords(attempt.endedBy).toLowerCase()} after ${duration(attempt.durationSeconds)}`}
          </p>
          {attempt.participantId || repeat ? (
            <p>
              {attempt.participantId ? (
                <>
                  {quiz.participantIdLabel ?? 'ID'}:{' '}
                  <bdi className="font-medium text-ink">{attempt.participantId}</bdi>
                </>
              ) : null}
              {attempt.participantId && repeat ? ', ' : null}
              {repeat ? `${repeat} by this person` : null}
            </p>
          ) : null}
        </>
      }
      actions={back}
    >
      <Figures
        figures={[
          { label: 'Score', value: `${attempt.score} of ${attempt.maxScore}` },
          { label: 'Correct', value: `${attempt.correctCount} of ${data.questions.length}` },
          { label: 'Place', value: attempt.rank },
          ...(attempt.passed === null
            ? []
            : [{ label: 'Result', value: attempt.passed ? 'Passed' : 'Not passed' }]),
        ]}
      />
      {error ? (
        <p role="status" className="notice rounded-none py-2.5 text-small">
          Could not refresh this sheet: {errorMessage(error)} This is the last version received.
        </p>
      ) : null}
      <ol aria-label="Answers" className="mt-6">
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
  const mark = question.mark === false ? 'cross' : question.mark ? 'tick' : answering ? null : 'blank';
  return (
    <li className="grid grid-cols-[2.25rem_1fr] gap-x-3 border-t border-line py-5">
      <span aria-hidden="true">{mark ? <Mark kind={mark} className="h-7 w-7" /> : null}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <h2 className="max-w-[60ch] text-lg">
            {question.position}. {question.prompt}
          </h2>
          <Grade mark={question.mark} points={question.pointsAwarded} answering={answering} />
        </div>
        {question.type === 'text' ? (
          <div className="mt-2">
            <p className="text-lg font-semibold break-words">
              {question.typed ?? <span className="font-normal text-ink-soft">Nothing typed</span>}
            </p>
            <p className="mt-1 text-ink-soft">
              Accepted: <span className="font-medium text-ink">{question.accepted.join(' / ')}</span>
            </p>
          </div>
        ) : (
          <ul className="mt-3 grid gap-2">
            {question.options.map((option, index) => (
              <li key={index} className="flex items-center gap-3">
                <span
                  className="bubble [--bubble-size:1.75rem]"
                  data-marked={option.chosen || undefined}
                  data-shape={question.type === 'multiple' ? 'square' : undefined}
                  aria-hidden="true"
                >
                  <span>{LETTERS[index]}</span>
                </span>
                <span className="min-w-0">
                  <span className={option.chosen ? 'font-semibold' : ''}>{option.text}</span>
                  {option.chosen ? <span className="sr-only">, marked</span> : null}
                  {option.correct ? (
                    <span className="ml-2 inline-flex items-center gap-1 text-small font-medium text-correct">
                      <span className="sr-only">, </span>
                      <Mark kind="tick" className="h-4 w-4" />
                      correct answer
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** The verdict in words, with the points. */
function Grade({ mark, points, answering }: { mark: boolean | null; points: number; answering: boolean }) {
  if (mark === null) {
    return <span className="text-ink-soft">{answering ? 'Not answered yet' : 'No answer'}</span>;
  }
  return (
    <span className={`font-semibold ${mark ? 'text-correct' : 'text-wrong'}`}>
      {mark ? `Correct, ${points} ${points === 1 ? 'point' : 'points'}` : 'Not correct, 0 points'}
    </span>
  );
}
