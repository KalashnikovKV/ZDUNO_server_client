import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  errorMessage,
  useDeleteQuizMutation,
  useDuplicateQuizMutation,
  useMeQuery,
  useQuizQuery,
  useSaveAsTemplateMutation,
  type QuizDetail,
} from '../api/api';
import { feedbackInWords } from '../lib/feedback';
import { bareUrl, calendarDay, duration, plural, pointsToPass, when } from '../lib/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { QrCode } from '../ui/QrCode';
import { StatusStamp } from '../ui/StatusStamp';
import { CloseQuizDialog } from './CloseQuizDialog';
import { KeyPreview } from './KeyPreview';
import { Results } from './Results';

/** A published or closed quiz: how to join, what to do next, and the results. */
export function Overview({ quiz, justPublished = false }: { quiz: QuizDetail; justPublished?: boolean }) {
  const navigate = useNavigate();
  const { data: me } = useMeQuery();
  const [dialog, setDialog] = useState<'close' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [duplicate, duplicating] = useDuplicateQuizMutation();
  const [saveAsTemplate, savingTemplate] = useSaveAsTemplateMutation();
  const [remove, removing] = useDeleteQuizMutation();
  const live = quiz.status === 'published';
  // Right after Publish the editor is gone: focus moves to the title and the code is announced.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const announcedFor = useRef(false);
  useEffect(() => {
    if (!justPublished || announcedFor.current || !live) return;
    announcedFor.current = true;
    headingRef.current?.focus();
    setAnnouncement(`Published. Code ${quiz.accessCode ?? ''}`);
  }, [justPublished, live, quiz.accessCode]);
  // A colleague may close the quiz: while it is live, re-read it now and then (not in a
  // background tab), so the code and the QR code do not stay up for a closed quiz.
  useQuizQuery(quiz.id, {
    pollingInterval: live ? 15_000 : 0,
    skipPollingIfUnfocused: true,
    refetchOnFocus: live,
  });
  const link = `${me?.participantAppUrl ?? window.location.origin}/q/${quiz.accessCode ?? ''}`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <section className="sheet">
        <header className="border-b-2 border-graphite px-5 pb-5 pt-6 sm:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <StatusStamp status={quiz.status} />
            <span className="text-sm text-graphite-soft">
              {live
                ? `Live since ${when(quiz.publishedAt ?? quiz.updatedAt).replace(/^\w/, (c) => c.toLowerCase())}`
                : `Closed ${when(quiz.closedAt ?? quiz.updatedAt).replace(/^\w/, (c) => c.toLowerCase())}`}
              {live && quiz.closesAt ? `, closes by itself on ${calendarDay(quiz.closesAt)}` : ''}
            </span>
          </div>
          <h1 ref={headingRef} tabIndex={-1} className="mt-2 text-[2rem] focus:outline-none sm:text-[2.5rem]">
            {quiz.title}
          </h1>
          <p role="status" className="sr-only">
            {announcement}
          </p>
          <p className="text-graphite-soft">
            {plural(quiz.questions.length, 'question')}, {plural(quiz.maxScore, 'point')},{' '}
            {duration(quiz.timeLimitSeconds)} to answer
            {quiz.passPercent === null
              ? ''
              : `, pass with ${pointsToPass(quiz.passPercent, quiz.maxScore)} points (${quiz.passPercent}%)`}
          </p>
          <p className="text-graphite-soft">
            {feedbackInWords(quiz.feedback, quiz.status)}
            {quiz.participantIdLabel ? ` Besides their name, they fill in “${quiz.participantIdLabel}”.` : ''}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {live ? (
              <>
                <Link
                  to={`/quizzes/${quiz.id}/present`}
                  className="btn btn-primary"
                  target="_blank"
                  rel="noopener"
                  aria-describedby="present-hint"
                >
                  Open presenter screen
                </Link>
                <button type="button" className="btn btn-secondary" onClick={() => setDialog('close')}>
                  Close quiz
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="btn btn-secondary"
              disabled={duplicating.isLoading}
              onClick={() => {
                void duplicate(quiz.id)
                  .unwrap()
                  .then((copy) => navigate(`/quizzes/${copy.id}`))
                  .catch(() => undefined);
              }}
            >
              Duplicate to edit
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={savingTemplate.isLoading}
              onClick={() => {
                void saveAsTemplate(quiz.id)
                  .unwrap()
                  .then(() => setNotice('Saved as a template for your company.'))
                  .catch(() => undefined);
              }}
            >
              Save as template
            </button>
            {me?.user.role === 'owner' ? (
              <button type="button" className="btn btn-quiet row-action" onClick={() => setDialog('delete')}>
                Delete quiz
              </button>
            ) : null}
          </div>
          {live ? (
            <p id="present-hint" className="mt-2 text-sm text-graphite-soft">
              The presenter screen is for a projector or a shared screen: the code, a QR code and who has
              joined, in large type. It opens in a new tab.
            </p>
          ) : null}
          {notice || duplicating.error || savingTemplate.error ? (
            <p role="status" className="notice mt-4" data-tone={notice ? undefined : 'error'}>
              {notice ?? errorMessage(duplicating.error ?? savingTemplate.error)}
            </p>
          ) : null}
        </header>

        {live && quiz.accessCode ? (
          <div className="grid gap-6 px-5 py-6 sm:px-8 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <p className="label mb-2">Code to join</p>
              <div className="flex flex-wrap items-center gap-3">
                <p
                  className="flex gap-1.5 sm:gap-2"
                  role="img"
                  aria-label={`Code ${quiz.accessCode.split('').join(' ')}`}
                >
                  {quiz.accessCode.split('').map((char, index) => (
                    <span key={index} className="char-box" aria-hidden="true">
                      {char}
                    </span>
                  ))}
                </p>
                <CopyButton text={quiz.accessCode} label="Copy code" />
              </div>
              <p className="label mb-1 mt-5">Link for phones and laptops</p>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={link}
                  target="_blank"
                  rel="noopener"
                  className="break-all text-lg font-medium underline underline-offset-2"
                >
                  {bareUrl(link)}
                </a>
                <CopyButton text={link} label="Copy link" />
              </div>
            </div>
            <QrCode
              value={link}
              label={`QR code for ${bareUrl(link)}`}
              className="h-40 w-40 justify-self-start rounded-[4px] border border-form-line md:justify-self-end"
            />
          </div>
        ) : (
          <p className="px-5 py-5 text-graphite-soft sm:px-8">
            Participants can no longer join or answer. The results below are final.
          </p>
        )}

        <div className="border-t border-form-line px-5 py-4 sm:px-8">
          <button
            type="button"
            className="btn btn-quiet -ml-2"
            aria-expanded={showKey}
            onClick={() => setShowKey(!showKey)}
          >
            {showKey ? 'Hide the answer key' : 'Show the answer key'}
          </button>
          {showKey ? <KeyPreview questions={quiz.questions} className="mt-3" /> : null}
        </div>
      </section>

      <Results quizId={quiz.id} live={live} />

      <CloseQuizDialog
        quizId={quiz.id}
        marksOnClose={quiz.feedback === 'after_close'}
        open={dialog === 'close'}
        onCancel={() => setDialog(null)}
        onDone={(alreadyClosed) => {
          setDialog(null);
          if (alreadyClosed) setNotice('A colleague had already closed this quiz.');
        }}
      />

      <ConfirmDialog
        open={dialog === 'delete'}
        title="Delete this quiz and its results?"
        confirmLabel="Delete quiz"
        tone="danger"
        busy={removing.isLoading}
        error={removing.error ? errorMessage(removing.error) : undefined}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          void remove(quiz.id)
            .unwrap()
            .then(() => navigate('/quizzes', { replace: true }))
            .catch(() => undefined);
        }}
      >
        {plural(quiz.attemptCount, 'answer sheet')} will be deleted with the quiz. Download the CSV first if
        you need them.
      </ConfirmDialog>
    </div>
  );
}
