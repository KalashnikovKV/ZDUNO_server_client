import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import {
  api,
  errorMessage,
  notOwnerAnyMore,
  useAuditInfiniteQuery,
  useMeQuery,
  type AuditEvent,
} from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { clockTime, dayInWords, dayKey, eventInWords } from '../lib/activity';
import { useDocumentTitle } from '../lib/title';
import { Loading } from '../ui/Loading';

const WHAT_IS_LOGGED =
  'Changes to the team and the company, published, closed and deleted quizzes, removed answer sheets and CSV downloads.';

/** The activity log of the company: owners only, newest first, older entries on request. */
export function ActivityPage() {
  useDocumentTitle('Activity · ZDUNO');
  const { data: me } = useMeQuery();
  const owner = me?.user.role === 'owner';
  if (!me) return null;
  return (
    <PageSheet
      title="Activity"
      meta={
        owner
          ? `Who did what in ${me.company.name}, newest first. Entries are kept for two years.`
          : 'Only owners see the activity log.'
      }
    >
      {owner ? (
        <ActivityLog meId={me.user.id} />
      ) : (
        <p className="px-5 py-8 text-graphite-soft sm:px-8">
          It lists who changed the team or the company, published, closed or deleted quizzes, removed answer
          sheets and downloaded results. Ask an owner if you need to know.
        </p>
      )}
    </PageSheet>
  );
}

function ActivityLog({ meId }: { meId: string }) {
  const dispatch = useDispatch();
  // Read again on every visit: what happened since is the point of the page.
  const { data, error, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } = useAuditInfiniteQuery(
    undefined,
    { refetchOnMountOrArgChange: true },
  );
  const refused = notOwnerAnyMore(error);
  // Another owner made this one an editor: the profile is read again and the page says so.
  useEffect(() => {
    if (refused) dispatch(api.util.invalidateTags(['Me']));
  }, [refused, dispatch]);

  const events = data?.pages.flatMap((page) => page.events) ?? [];
  // After "Load older" focus moves to the first entry that came in, not back to the page top.
  const listRef = useRef<HTMLDivElement>(null);
  const focusFrom = useRef<number | null>(null);
  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || isFetchingNextPage) return;
    focusFrom.current = null;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${from}"]`)?.focus();
  }, [events.length, isFetchingNextPage]);

  if (error && !data) {
    return (
      <p role="alert" className="notice m-5 sm:m-8" data-tone="error">
        {refused
          ? 'Another owner has made you an editor, so the activity log is closed to you.'
          : errorMessage(error)}
      </p>
    );
  }
  if (isLoading || !data) return <Loading />;
  if (events.length === 0) {
    return (
      <div className="px-5 py-12 sm:px-8">
        <div className="blank-rows" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <h2 className="text-2xl">Nothing on record yet.</h2>
        <p className="mt-1 max-w-[52ch] text-graphite-soft">{WHAT_IS_LOGGED}</p>
      </div>
    );
  }

  const days = groupByDay(events);
  return (
    <div ref={listRef}>
      {days.map((day) => (
        <section key={day.key} aria-labelledby={`day-${day.key}`}>
          <h2 id={`day-${day.key}`} className="label border-b border-form-line px-5 pt-6 pb-1.5 sm:px-8">
            {dayInWords(day.events[0]!.event.at)}
          </h2>
          <ol className="band-rows">
            {day.events.map(({ event, index }) => (
              <EventRow key={event.id} event={event} index={index} meId={meId} />
            ))}
          </ol>
        </section>
      ))}
      {error ? (
        <p role="alert" className="notice mx-5 mt-4 sm:mx-8" data-tone="error">
          Could not load older entries. {errorMessage(error)}
        </p>
      ) : null}
      <div className="px-5 py-5 sm:px-8">
        {hasNextPage ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={isFetchingNextPage}
            onClick={() => {
              focusFrom.current = events.length;
              void fetchNextPage();
            }}
          >
            {isFetchingNextPage ? 'Loading…' : 'Load older'}
          </button>
        ) : (
          <p className="text-sm text-graphite-soft">That is everything on record. {WHAT_IS_LOGGED}</p>
        )}
      </div>
    </div>
  );
}

function EventRow({ event, index, meId }: { event: AuditEvent; index: number; meId: string }) {
  const { actor, what, changes } = eventInWords(event, meId);
  return (
    <li
      data-index={index}
      tabIndex={-1}
      className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 border-b border-form-line/60 px-5 py-3 focus-visible:-outline-offset-4 sm:grid-cols-[4rem_minmax(0,1fr)] sm:px-8"
    >
      <time dateTime={event.at} className="condensed tabular pt-px text-form-strong">
        {clockTime(event.at)}
      </time>
      <div className="min-w-0">
        <p className="break-words">
          <bdi className="font-medium">{actor}</bdi> {what}
        </p>
        {changes.length ? (
          <ul className="mt-0.5 text-sm text-graphite-soft">
            {changes.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

/** Consecutive entries of one local day, each with its place in the whole list. */
function groupByDay(events: AuditEvent[]) {
  const days: { key: string; events: { event: AuditEvent; index: number }[] }[] = [];
  events.forEach((event, index) => {
    const key = dayKey(event.at);
    const last = days.at(-1);
    if (last?.key === key) last.events.push({ event, index });
    else days.push({ key, events: [{ event, index }] });
  });
  return days;
}
