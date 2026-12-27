import { memo } from 'react';
import { Link } from 'react-router-dom';
import type { AttemptResult, QuizResults } from '../api/types';
import { duration, endedInWords, repeatSheet } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { hardestOf } from '../lib/ranking';
import { Dot } from '../ui/Dot';

/** Up to this many questions the table has a column per question; a longer quiz gets a strip. */
const COLUMNS_UP_TO = 12;

/** Every sheet of the quiz, best first, with a mark per question where there is room for one. */
export function ResultsTable({
  results,
  quizId,
  owner,
  onRemove,
}: {
  results: QuizResults;
  quizId: string;
  /** Only the owner removes sheets (the API checks it too), like deleting a quiz with results. */
  owner: boolean;
  onRemove: (row: AttemptResult) => void;
}) {
  // Below 40rem (Tailwind's sm) the table keeps only place, name and score; Remove moves under the
  // name. Chosen in code, not CSS, so the row has one Remove button, not a hidden second one.
  const wide = useMediaQuery('(min-width: 40rem)');
  const roomy = useMediaQuery('(min-width: 72rem)', false);
  // A column for the ID when the quiz asks for one, headed by the quiz's own label.
  const idColumn = results.quiz.participantIdLabel;
  const columns = roomy && results.questions.length <= COLUMNS_UP_TO ? results.questions : null;
  const hardest = hardestOf(results.questions);
  const anyAnswers = results.questions.some((question) => question.answered > 0);
  return (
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
          {results.attempts.map((row) => (
            <ResultRow
              key={row.id}
              row={row}
              quizId={quizId}
              idLabel={idColumn}
              owner={owner}
              wide={wide}
              columns={columns !== null}
              hardest={hardest ? hardest.position - 1 : -1}
              onRemove={onRemove}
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
  );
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
