import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { errorMessage, useMeQuery, useQuizQuery, useResultsQuery } from '../api/api';
import { CloseQuizDialog } from '../components/CloseQuizDialog';
import { bareUrl, duration, plural } from '../lib/format';
import { useFullscreen } from '../lib/fullscreen';
import { handedIn } from '../lib/ranking';
import { Logo } from '../ui/Logo';
import { QrCode } from '../ui/QrCode';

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

  return (
    <main className="flex min-h-dvh flex-col bg-sheet">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-graphite px-6 py-4 sm:px-12">
        <div className="flex min-w-0 items-baseline gap-4">
          <Logo className="text-[2.25rem]" />
          <span className="condensed truncate text-xl text-graphite-soft">{me.company.name}</span>
        </div>
        <div className="flex flex-wrap gap-2">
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

      <div className="grid flex-1 items-center gap-10 px-6 py-10 sm:px-12 lg:grid-cols-[1fr_auto] lg:gap-16">
        <div className="min-w-0">
          <h1 className="text-[clamp(2.25rem,4.5vw,4rem)]">{quiz.title}</h1>
          <p className="mt-2 text-2xl text-graphite-soft">
            {plural(quiz.questions.length, 'question')} · {duration(quiz.timeLimitSeconds)}
          </p>
          {live && quiz.accessCode ? (
            <>
              <p className="label mt-8 text-xl!">Open {bareUrl(me.participantAppUrl)} and type the code</p>
              <p
                className="mt-3 flex gap-[clamp(0.4rem,1vw,1rem)]"
                role="img"
                aria-label={`Code ${quiz.accessCode.split('').join(' ')}`}
              >
                {quiz.accessCode.split('').map((char, index) => (
                  <span
                    key={index}
                    aria-hidden="true"
                    className="char-box h-[clamp(4.5rem,11vw,9rem)]! w-[clamp(3.6rem,8.5vw,7rem)]! border-2! text-[clamp(3rem,7.5vw,6.25rem)]!"
                  >
                    {char}
                  </span>
                ))}
              </p>
              <p className="mt-6 text-xl text-graphite-soft">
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
              className="h-[clamp(12rem,24vw,22rem)] w-[clamp(12rem,24vw,22rem)] rounded-[4px] border border-form-line"
            />
            <figcaption className="mt-2 text-center text-lg text-graphite-soft">
              or scan with a phone camera
            </figcaption>
          </figure>
        ) : null}
      </div>

      <footer className="grid gap-6 border-t-2 border-graphite px-6 py-6 sm:px-12 md:grid-cols-[auto_1fr] md:items-start">
        <p className="condensed text-[1.75rem] font-semibold leading-tight" role="status" aria-live="polite">
          {results ? plural(results.summary.participants, 'person', 'people') : '0 people'} joined
          <span className="block text-xl font-normal text-graphite-soft">
            {results?.summary.finished ?? 0} handed in
          </span>
        </p>
        {top.length ? (
          <div>
            <p id="top-title" className="label md:text-right">
              Top scores
            </p>
            <ol className="mt-1 flex flex-wrap gap-x-8 gap-y-2 md:justify-end" aria-labelledby="top-title">
              {top.map((row) => (
                <li key={row.id} className="flex items-baseline gap-2 text-xl">
                  <span className="condensed tabular font-semibold text-form">{row.rank}</span>
                  <bdi className="max-w-[14rem] truncate">{row.participantName}</bdi>
                  <span className="condensed tabular font-semibold">
                    {row.score}
                    <span className="font-normal text-graphite-soft">/{row.maxScore}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </footer>

      <CloseQuizDialog
        quizId={quiz.id}
        open={closing}
        onCancel={() => setClosing(false)}
        onDone={() => setClosing(false)}
      />
    </main>
  );
}
