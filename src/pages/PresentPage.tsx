import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage, useMeQuery, useQuizQuery, useResultsQuery } from '../api/api';
import { CloseQuizDialog } from '../components/CloseQuizDialog';
import { bareUrl, duration, plural } from '../lib/format';
import { useFullscreen } from '../lib/fullscreen';
import { handedIn } from '../lib/ranking';
import { Logo } from '../ui/Logo';
import { QrCode } from '../ui/QrCode';
import { useDocumentTitle } from '../lib/title';

/** For the projector: the code, the link, a QR code, and who has joined. */
export function PresentPage() {
  const id = useParams().id ?? '';
  const { data: me } = useMeQuery();
  const { data: quiz, error } = useQuizQuery(id);
  // Results are polled, the quiz is not: they notice first when someone closes the quiz.
  // No skipPollingIfUnfocused: the projector window is rarely the focused one.
  const { data: results } = useResultsQuery(id, {
    skip: !quiz,
    pollingInterval: quiz?.status === 'published' ? 3000 : 0,
  });
  const live = (results?.quiz.status ?? quiz?.status) === 'published';
  const fullscreen = useFullscreen();
  const [closing, setClosing] = useState(false);
  useDocumentTitle(
    quiz
      ? live && quiz.accessCode
        ? `Code ${quiz.accessCode} · ${quiz.title} · ZDUNO`
        : `${quiz.title} · ZDUNO`
      : undefined,
  );

  if (error) {
    return (
      <main className="grid min-h-dvh place-items-center p-8">
        <p role="alert" className="notice" data-tone="error">
          {errorMessage(error)}
        </p>
      </main>
    );
  }
  if (!quiz || !me)
    return <main className="grid min-h-dvh place-items-center text-graphite-soft">Loading…</main>;

  const link = `${me.participantAppUrl}/q/${quiz.accessCode ?? ''}`;
  const top = handedIn(results?.attempts ?? []).slice(0, 5);
  const finished = results?.summary.finished ?? 0;

  return (
    // At least the window's height, not exactly it: on a phone or in a small window the poster
    // scrolls instead of the code sliding under the header.
    <main className="poster grid min-h-dvh grid-rows-[auto_1fr_auto] bg-sheet print:min-h-0">
      <header className="poster-head flex flex-wrap items-center justify-between gap-4 border-b-2 border-graphite px-6 py-3 sm:px-12">
        <div className="flex min-w-0 items-baseline gap-4">
          <Logo className="text-[2.25rem]" />
          <span className="condensed truncate text-xl text-graphite-soft">{me.company.name}</span>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {live ? (
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              Print poster
            </button>
          ) : null}
          {fullscreen.supported ? (
            <button type="button" className="btn btn-secondary" onClick={fullscreen.toggle}>
              {fullscreen.active ? 'Exit full screen' : 'Enter full screen'}
            </button>
          ) : null}
          {live ? (
            <button type="button" className="btn btn-secondary" onClick={() => setClosing(true)}>
              Close quiz
            </button>
          ) : null}
          <Link to={`/quizzes/${quiz.id}`} className="btn btn-quiet">
            Back to the quiz
          </Link>
        </div>
      </header>

      <div className="poster-body grid min-h-0 content-center items-center gap-6 px-6 py-[clamp(1.5rem,4.5dvh,3rem)] sm:px-12 lg:grid-cols-[1fr_auto] lg:gap-16">
        <div className="min-w-0">
          <h1 className="text-[clamp(2rem,min(4vw,6.5dvh),3.75rem)]">{quiz.title}</h1>
          <p className="present-meta mt-1 text-graphite-soft">
            {plural(quiz.questions.length, 'question')} · {duration(quiz.timeLimitSeconds)}
          </p>
          {live && quiz.accessCode ? (
            <>
              <p className="poster-line mt-[clamp(1rem,2.5dvh,2rem)]">
                <span className="label present-field-label">Open on a phone</span>
                <span className="present-url">{bareUrl(me.participantAppUrl)}</span>
              </p>
              <p className="label present-field-label mt-[clamp(0.75rem,2dvh,1.5rem)]">and type the code</p>
              <p
                className="present-code mt-2 flex gap-[clamp(0.4rem,1vw,1rem)]"
                role="img"
                aria-label={`Code ${quiz.accessCode.split('').join(' ')}`}
              >
                {quiz.accessCode.split('').map((char, index) => (
                  <span
                    key={index}
                    aria-hidden="true"
                    className="char-box print:h-[40mm]! print:w-[29mm]! print:border-black! print:text-[54pt]!"
                  >
                    {char}
                  </span>
                ))}
              </p>
              <p className="present-meta mt-[clamp(0.75rem,2dvh,1.5rem)] text-graphite-soft">
                Everyone answers at their own pace: there is no start to wait for.
              </p>
            </>
          ) : (
            <p className="mt-6 text-2xl text-graphite-soft">This quiz is closed.</p>
          )}
        </div>
        {live ? (
          <figure className="justify-self-start lg:justify-self-end">
            <QrCode
              value={link}
              label={`QR code for ${bareUrl(link)}`}
              className="present-qr rounded-[4px] border border-form-line print:h-[150mm]! print:w-[150mm]! print:border-0!"
            />
            <figcaption className="mt-2 text-center text-lg text-graphite-soft">
              or scan with a phone camera
            </figcaption>
          </figure>
        ) : null}
      </div>

      <footer className="no-print grid gap-6 border-t-2 border-graphite px-6 py-[clamp(0.5rem,1.5dvh,1rem)] sm:px-12 md:grid-cols-[auto_1fr] md:items-end md:gap-12">
        <p className="flex items-center gap-6 pb-3" role="status" aria-live="polite">
          <span className="sheet-stack" data-stack={Math.min(finished, 3)}>
            {finished}
          </span>{' '}
          <span className="condensed text-[1.75rem] font-semibold leading-tight">
            handed in
            <span className="block text-xl font-normal text-graphite-soft">
              {results ? plural(results.summary.participants, 'person', 'people') : '0 people'} joined
            </span>
          </span>
        </p>
        {top.length ? (
          <table className="ledger md:justify-self-end">
            <caption className="label">Top scores</caption>
            <thead>
              <tr>
                <th scope="col" className="no">
                  No.
                </th>
                <th scope="col">Name</th>
                <th scope="col" className="score">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {top.map((row) => (
                <tr key={row.id}>
                  <td className="no">{row.rank}</td>
                  <td className="name">
                    <bdi>{row.participantName}</bdi>
                  </td>
                  <td className="score">
                    <span className="pen">{row.score}</span>
                    <span className="of">/{row.maxScore}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
