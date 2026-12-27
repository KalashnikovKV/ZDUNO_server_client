import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMeQuery, useQuizQuery, useResultsQuery } from '../api/api';
import { errorMessage } from '../api/errors';
import { CloseQuizDialog } from '../components/CloseQuizDialog';
import { bareUrl, duration, plural } from '../lib/format';
import { useFullscreen } from '../lib/fullscreen';
import { scoresWait } from '../lib/feedback';
import { isId } from '../lib/ids';
import { handedIn } from '../lib/ranking';
import { CodeBubbles } from '../ui/CodeBoxes';
import { Logo } from '../ui/Logo';
import { QrCode } from '../ui/QrCode';
import { useDocumentTitle } from '../lib/title';
import { ErrorNotice } from '../ui/ErrorNotice';

/** Up to this many people each get a bubble in the strip; more would not fit on it. */
const DOTS_UP_TO = 40;

/** For the projector: the code, the link, a QR code, and who has joined. */
export function PresentPage() {
  const id = useParams().id ?? '';
  const { data: me } = useMeQuery();
  const valid = isId(id);
  const { data: quiz, error } = useQuizQuery(id, { skip: !valid });
  // Results are polled, the quiz is not: they notice first when someone closes the quiz.
  // No skipPollingIfUnfocused: the projector window is rarely the focused one.
  const { data: results } = useResultsQuery(id, {
    skip: !quiz,
    pollingInterval: quiz?.status === 'published' ? 3000 : 0,
  });
  const status = results?.quiz.status ?? quiz?.status;
  const live = status === 'published';
  const fullscreen = useFullscreen();
  const [closing, setClosing] = useState(false);
  useDocumentTitle(
    quiz
      ? live && quiz.accessCode
        ? `Code ${quiz.accessCode} · ${quiz.title} · ZDUNO`
        : `${quiz.title} · ZDUNO`
      : undefined,
  );

  if (!valid || error) {
    return (
      <main className="grid min-h-dvh place-items-center p-8">
        <ErrorNotice>
          <p>{valid ? errorMessage(error) : 'Quiz not found.'}</p>
          <Link to="/quizzes" className="btn btn-quiet -ml-3">
            All quizzes
          </Link>
        </ErrorNotice>
      </main>
    );
  }
  if (!quiz || !me) return <main className="grid min-h-dvh place-items-center text-ink-soft">Loading…</main>;

  const link = `${me.participantAppUrl}/q/${quiz.accessCode ?? ''}`;
  // The room sees no scores before the people in it may see their own.
  const waiting = scoresWait(quiz.feedback, status ?? quiz.status);
  const top = waiting ? [] : handedIn(results?.attempts ?? []).slice(0, 3);
  const finished = results?.summary.finished ?? 0;
  const joined = results?.summary.participants ?? 0;

  return (
    // At least the window's height, not exactly it: on a phone or in a small window the poster
    // scrolls instead of the code sliding under the header.
    <main className="poster stage flex min-h-dvh flex-col print:min-h-0">
      <header className="no-print flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 pt-4 sm:px-14">
        <div className="flex min-w-0 items-center gap-4">
          <Logo className="text-[1.75rem]" />
          <span className="truncate text-xl">{me.company.name}</span>
        </div>
        <div className="-mx-3 flex flex-wrap">
          {live ? (
            <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
              Print poster
            </button>
          ) : null}
          {fullscreen.supported ? (
            <button type="button" className="btn btn-quiet" onClick={fullscreen.toggle}>
              {fullscreen.active ? 'Exit full screen' : 'Enter full screen'}
            </button>
          ) : null}
          {live ? (
            <button type="button" className="btn btn-quiet" onClick={() => setClosing(true)}>
              Close quiz
            </button>
          ) : null}
          <Link to={`/quizzes/${quiz.id}`} className="btn btn-quiet">
            Back to the quiz
          </Link>
        </div>
      </header>

      <div className="poster-body flex flex-1 flex-col justify-evenly gap-6 px-6 py-[clamp(1rem,3dvh,2.5rem)] sm:px-14">
        <div className="poster-top flex flex-wrap items-start justify-between gap-6 md:flex-nowrap md:gap-12">
          <div className="min-w-0">
            <h1 className="present-title line-clamp-2 break-words">{quiz.title}</h1>
            {live && quiz.accessCode ? (
              <p className="present-line mt-[clamp(0.5rem,2dvh,1.5rem)]">
                Scan the code, or open <strong>{bareUrl(me.participantAppUrl)}</strong> and type these six
                characters
              </p>
            ) : (
              <p className="present-line mt-6">This quiz is closed.</p>
            )}
            <p className="mt-[clamp(0.25rem,1dvh,0.75rem)] text-xl">
              {plural(quiz.questions.length, 'question')}, {duration(quiz.timeLimitSeconds)}. Everyone answers
              at their own pace.
            </p>
          </div>
          {live ? (
            <QrCode value={link} label={`QR code for ${bareUrl(link)}`} className="present-qr flex-none" />
          ) : null}
        </div>
        {live && quiz.accessCode ? (
          <CodeBubbles code={quiz.accessCode} line className="present-code" />
        ) : null}
      </div>

      <footer className="present-strip no-print flex flex-wrap items-center justify-between gap-x-12 gap-y-4 px-6 py-[clamp(1rem,3dvh,2rem)] sm:px-14">
        <div>
          <p role="status" aria-live="polite" className="font-semibold">
            {finished} of {joined} handed in
          </p>
          {joined > 0 && joined <= DOTS_UP_TO ? (
            <div className="present-dots mt-3" aria-hidden="true">
              {Array.from({ length: joined }, (_, index) => (
                <span key={index} data-filled={index < finished || undefined} />
              ))}
            </div>
          ) : null}
        </div>
        {top.length ? (
          <section aria-labelledby="top-scores" className="min-w-0">
            <h2 id="top-scores" className="text-ground">
              Top scores
            </h2>
            <ol className="flex flex-wrap gap-x-10 gap-y-1">
              {top.map((row) => (
                <li key={row.id} className="flex min-w-0 items-baseline gap-3">
                  <bdi className="max-w-[12ch] truncate font-semibold">{row.participantName}</bdi>
                  <span className="tabular whitespace-nowrap">
                    {row.score} of {row.maxScore}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : waiting ? (
          <p>Scores appear here after the quiz closes.</p>
        ) : null}
      </footer>

      <CloseQuizDialog
        quizId={quiz.id}
        marksOnClose={quiz.feedback === 'after_close'}
        open={closing}
        onCancel={() => setClosing(false)}
        onDone={() => setClosing(false)}
      />
    </main>
  );
}
