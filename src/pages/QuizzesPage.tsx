import { useRef, useState } from 'react';
import { Loading } from '../ui/Loading';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { useQuizzesQuery } from '../api/api';
import { errorMessage } from '../api/errors';
import type { QuizStatus, QuizSummary } from '../api/types';
import { PageSheet } from '../components/PageSheet';
import { duration, plural, when } from '../lib/format';
import { matchesSearch } from '../lib/search';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { CodeBubbles } from '../ui/CodeBoxes';
import { StatusDot } from '../ui/StatusDot';
import { useDocumentTitle } from '../lib/title';
import { ErrorNotice } from '../ui/ErrorNotice';

type Filter = 'all' | QuizStatus;

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Live' },
  { value: 'draft', label: 'Drafts' },
  { value: 'closed', label: 'Closed' },
] as const;

const isFilter = (value: string): value is Filter => FILTERS.some((option) => option.value === value);

export function QuizzesPage() {
  useDocumentTitle('Quizzes · ZDUNO');
  // Copied into the address, so coming back from a quiz shows the same list. The page keeps its
  // own copy: the address updates a moment later, and a field bound to it would drop keystrokes.
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>(() => {
    const status = params.get('status') ?? 'all';
    return isFilter(status) ? status : 'all';
  });
  const [search, setSearch] = useState(() => params.get('q') ?? '');
  // A link or Back/Forward that lands on another ?status= or ?q= wins over the page's copy. Our own
  // updates replace the entry, so they are not read back (that would undo fresh keystrokes).
  const location = useLocation();
  const navigationType = useNavigationType();
  const [seenKey, setSeenKey] = useState(location.key);
  if (location.key !== seenKey) {
    setSeenKey(location.key);
    if (navigationType !== 'REPLACE') {
      const status = params.get('status') ?? 'all';
      setFilter(isFilter(status) ? status : 'all');
      setSearch(params.get('q') ?? '');
    }
  }
  const searchRef = useRef<HTMLInputElement>(null);
  const remember = (key: 'status' | 'q', value: string, empty: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === empty) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true },
    );
  const choose = (value: Filter) => {
    setFilter(value);
    remember('status', value, 'all');
  };
  const find = (value: string) => {
    setSearch(value);
    remember('q', value, '');
  };
  // currentData: while another status loads, do not show the previous status's list under it.
  const { currentData: quizzes, error } = useQuizzesQuery(filter === 'all' ? undefined : filter);
  const found = quizzes?.filter((quiz) => matchesSearch(quiz, search));
  // The quiz that is live now stands above the list, unless something is being looked for.
  const liveNow =
    filter === 'all' && !search.trim() ? quizzes?.find((q) => q.status === 'published') : undefined;
  const shown = found?.filter((quiz) => quiz !== liveNow);

  return (
    <PageSheet
      title="Quizzes"
      actions={
        <Link to="/quizzes/new" className="btn btn-primary">
          New quiz
        </Link>
      }
    >
      {liveNow ? <LiveBand quiz={liveNow} /> : null}
      {/* Filters mean nothing before the first quiz exists. */}
      {filter === 'all' && quizzes?.length === 0 ? null : (
        <div className="mt-7 mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <ChoiceBubbles
            legend="Show"
            hideLegend
            look="pills"
            value={filter}
            options={FILTERS}
            onChange={choose}
          />
          <div className="w-full sm:w-64">
            <label htmlFor="quiz-search" className="sr-only">
              Find a quiz
            </label>
            <input
              ref={searchRef}
              id="quiz-search"
              type="search"
              className="input"
              placeholder="Find by title or code"
              value={search}
              onChange={(event) => find(event.target.value)}
              maxLength={200}
              autoComplete="off"
            />
          </div>
        </div>
      )}
      <p role="status" className="sr-only">
        {search.trim() && found ? `${plural(found.length, 'quiz', 'quizzes')} found.` : ''}
      </p>

      {error ? (
        <ErrorNotice className="mt-5">{errorMessage(error)}</ErrorNotice>
      ) : !quizzes || !shown ? (
        <Loading className="py-10" />
      ) : quizzes.length === 0 ? (
        <div className="py-12">
          <h2 className="text-heading">
            {filter === 'all' ? 'No quizzes yet' : 'No quizzes with this status'}
          </h2>
          <p className="mt-1 max-w-[52ch] text-ink-soft">
            {filter === 'all'
              ? 'Start from a ready-made template or an empty quiz. You can change every question before publishing.'
              : 'No quizzes have this status. Choose All to see every quiz.'}
          </p>
          {filter === 'all' ? (
            <Link to="/quizzes/new" className="btn btn-primary mt-6">
              Make the first quiz
            </Link>
          ) : null}
        </div>
      ) : shown.length === 0 && liveNow ? null : shown.length === 0 ? (
        <div className="py-12">
          <h2 className="text-heading">No quiz matches “{search.trim()}”</h2>
          <p className="mt-1 max-w-[52ch] text-ink-soft">
            {filter === 'all'
              ? 'Check the spelling, or search by the six-character code.'
              : 'It may have another status: choose All to search every quiz.'}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-6"
            onClick={() => {
              find('');
              // The button goes away with the empty result; the search box is where to go on.
              searchRef.current?.focus();
            }}
          >
            Clear the search
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Quizzes of your company</caption>
            <thead>
              <tr className="table-head border-b border-line [&>th:first-child]:pl-0">
                <th scope="col" className="pl-5!">
                  Title
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="hidden pr-5! sm:table-cell">
                  Code
                </th>
                <th scope="col" className="hidden text-right md:table-cell">
                  Questions
                </th>
                <th scope="col" className="hidden text-right sm:table-cell">
                  Participants
                </th>
                <th scope="col" className="hidden xl:table-cell">
                  Changed
                </th>
                <th scope="col" className="hidden sm:table-cell">
                  <span className="sr-only">Go on</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((quiz) => (
                <tr
                  key={quiz.id}
                  className="border-b border-line [&>td]:px-3 [&>td]:py-3 [&>td:first-child]:pl-0 [&>td:last-child]:pr-0"
                >
                  <td className="pl-5!">
                    <Link
                      to={`/quizzes/${quiz.id}`}
                      className="text-lg font-semibold underline-offset-4 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                    >
                      {quiz.title}
                    </Link>
                    <span className="block text-small text-ink-soft">
                      {duration(quiz.timeLimitSeconds)} to answer
                      {/* On a phone the code and participants columns are hidden; both move here. */}
                      <span className="sm:hidden">, {plural(quiz.attemptCount, 'participant')}</span>
                      {quiz.accessCode ? (
                        <span className="block sm:hidden">Code {quiz.accessCode}</span>
                      ) : null}
                    </span>
                  </td>
                  <td>
                    <StatusDot status={quiz.status} />
                  </td>
                  <td className="hidden font-semibold tracking-wider sm:table-cell">
                    {quiz.accessCode ?? <span className="text-ink-soft">—</span>}
                  </td>
                  <td className="tabular hidden text-right md:table-cell">{quiz.questionCount}</td>
                  <td className="tabular hidden text-right sm:table-cell">{quiz.attemptCount}</td>
                  <td className="hidden whitespace-nowrap text-small text-ink-soft xl:table-cell">
                    {when(quiz.updatedAt)}
                  </td>
                  <td className="hidden text-right sm:table-cell">
                    <Link
                      to={`/quizzes/${quiz.id}`}
                      className="btn btn-quiet -mr-3"
                      aria-label={`${quiz.status === 'draft' ? 'Edit' : 'Results of'} ${quiz.title}`}
                    >
                      {quiz.status === 'draft' ? 'Edit' : 'Results'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageSheet>
  );
}

/** The quiz people are answering now: its code and the two places to go to. */
function LiveBand({ quiz }: { quiz: QuizSummary }) {
  return (
    <section aria-labelledby="live-now" className="band ground">
      <div className="flex min-w-0 flex-[1_1_18rem] flex-col">
        <h2 id="live-now" className="text-[2rem] leading-tight font-bold break-words">
          {quiz.title}
        </h2>
        <p className="mt-1.5 mb-6">Live now, {plural(quiz.attemptCount, 'person', 'people')} joined</p>
        <div className="mt-auto flex flex-wrap gap-3">
          <Link to={`/quizzes/${quiz.id}`} className="btn btn-primary">
            See results
          </Link>
          <Link
            to={`/quizzes/${quiz.id}/present`}
            className="btn btn-secondary"
            target="_blank"
            rel="noopener"
          >
            Presenter screen
          </Link>
        </div>
      </div>
      {quiz.accessCode ? (
        <CodeBubbles code={quiz.accessCode} line className="w-full max-w-[25rem] gap-2! self-center" />
      ) : null}
    </section>
  );
}
