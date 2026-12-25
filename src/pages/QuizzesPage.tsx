import { useRef, useState } from 'react';
import { Loading } from '../ui/Loading';
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { errorMessage, useQuizzesQuery, type QuizStatus } from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { duration, plural, when } from '../lib/format';
import { matchesSearch } from '../lib/search';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { StatusStamp } from '../ui/StatusStamp';
import { useDocumentTitle } from '../lib/title';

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
  const shown = quizzes?.filter((quiz) => matchesSearch(quiz, search));

  return (
    <PageSheet
      title="Quizzes"
      actions={
        <Link to="/quizzes/new" className="btn btn-primary">
          New quiz
        </Link>
      }
    >
      {/* Filters mean nothing before the first quiz exists. */}
      {filter === 'all' && quizzes?.length === 0 ? null : (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-form-line px-5 py-3 sm:px-8">
          <ChoiceBubbles legend="Show" hideLegend value={filter} options={FILTERS} onChange={choose} />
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
        {search.trim() && shown ? `${plural(shown.length, 'quiz', 'quizzes')} found.` : ''}
      </p>

      {error ? (
        <p role="alert" className="notice m-5 sm:m-8" data-tone="error">
          {errorMessage(error)}
        </p>
      ) : !quizzes || !shown ? (
        <Loading className="px-5 py-10 sm:px-8" />
      ) : quizzes.length === 0 ? (
        <div className="px-5 py-12 sm:px-8">
          <div className="blank-rows" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <h2 className="text-2xl">
            {filter === 'all' ? 'No quizzes on file.' : 'No quizzes with this status'}
          </h2>
          <p className="mt-1 max-w-[52ch] text-graphite-soft">
            {filter === 'all'
              ? 'Start from a ready-made template or a blank sheet. You can change every question before publishing.'
              : 'No quizzes have this status. Choose All to see every quiz.'}
          </p>
          {filter === 'all' ? (
            <Link to="/quizzes/new" className="btn btn-primary mt-6">
              Make the first quiz
            </Link>
          ) : null}
        </div>
      ) : shown.length === 0 ? (
        <div className="px-5 py-12 sm:px-8">
          <h2 className="text-2xl">No quiz matches “{search.trim()}”</h2>
          <p className="mt-1 max-w-[52ch] text-graphite-soft">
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
              <tr className="table-head border-b border-form-line">
                <th scope="col" className="pl-5! sm:pl-8!">
                  Title
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="pr-5! sm:pr-3!">
                  Code
                </th>
                <th scope="col" className="hidden text-right md:table-cell">
                  Questions
                </th>
                <th scope="col" className="hidden text-right sm:table-cell sm:pr-8! lg:pr-3!">
                  Participants
                </th>
                <th scope="col" className="hidden pr-5! sm:pr-8! lg:table-cell">
                  Changed
                </th>
              </tr>
            </thead>
            <tbody className="band-rows">
              {shown.map((quiz) => (
                <tr key={quiz.id} className="border-b border-form-line/60 [&>td]:px-3 [&>td]:py-3">
                  <td className="pl-5! sm:pl-8!">
                    <Link
                      to={`/quizzes/${quiz.id}`}
                      className="font-medium underline-offset-2 hover:underline pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
                    >
                      {quiz.title}
                    </Link>
                    <span className="block text-sm text-graphite-soft">
                      {duration(quiz.timeLimitSeconds)} to answer
                      {/* On a phone the participants column is hidden; the count moves here. */}
                      <span className="sm:hidden">, {plural(quiz.attemptCount, 'participant')}</span>
                    </span>
                  </td>
                  <td>
                    <StatusStamp status={quiz.status} />
                  </td>
                  <td className="condensed tabular pr-5! text-lg font-semibold tracking-[0.06em] sm:pr-3!">
                    {quiz.accessCode ?? <span className="text-graphite-soft">—</span>}
                  </td>
                  <td className="tabular hidden text-right md:table-cell">{quiz.questionCount}</td>
                  <td className="tabular hidden text-right sm:table-cell sm:pr-8! lg:pr-3!">
                    {quiz.attemptCount}
                  </td>
                  <td className="hidden whitespace-nowrap pr-5! text-sm text-graphite-soft sm:pr-8! lg:table-cell">
                    {when(quiz.updatedAt)}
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
