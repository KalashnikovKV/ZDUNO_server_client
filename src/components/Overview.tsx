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
import { CodeBubbles } from '../ui/CodeBoxes';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { CopyButton } from '../ui/CopyButton';
import { QrCode } from '../ui/QrCode';
import { StatusDot } from '../ui/StatusDot';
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <div>
        <section aria-label={live ? 'Live quiz' : 'Closed quiz'} className={live ? 'band ground' : ''}>
          <div className="flex min-w-0 flex-[1_1_20rem] flex-col">
            <h1 ref={headingRef} tabIndex={-1} className="break-words">
              {quiz.title}
            </h1>
            <p role="status" className="sr-only">
              {announcement}
            </p>
            <p className="mt-2 flex flex-wrap items-center gap-x-3">
              {live ? null : <StatusDot status={quiz.status} />}
              <span>
                {live
                  ? `Live since ${when(quiz.publishedAt ?? quiz.updatedAt).replace(/^\w/, (c) => c.toLowerCase())}`
                  : `Closed ${when(quiz.closedAt ?? quiz.updatedAt).replace(/^\w/, (c) => c.toLowerCase())}`}
                {live && quiz.closesAt ? `, closes by itself on ${calendarDay(quiz.closesAt)}` : ''}
              </span>
            </p>
            <p className="mt-1 text-ink-soft">
              {plural(quiz.questions.length, 'question')}, {plural(quiz.maxScore, 'point')},{' '}
              {duration(quiz.timeLimitSeconds)} to answer
              {quiz.passPercent === null
                ? ''
                : `, pass with ${pointsToPass(quiz.passPercent, quiz.maxScore)} points (${quiz.passPercent}%)`}
            </p>
            <p className="max-w-[60ch] text-ink-soft">
              {feedbackInWords(quiz.feedback, quiz.status)}
              {quiz.participantIdLabel
                ? ` Besides their name, they fill in “${quiz.participantIdLabel}”.`
                : ''}
            </p>
            {live ? (
              <div className="mt-auto flex flex-wrap gap-3 pt-6">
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
                <span id="present-hint" className="sr-only">
                  For a projector or a shared screen, in large type. It opens in a new tab.
                </span>
              </div>
            ) : (
              <p className="mt-3">Participants can no longer join or answer. The results below are final.</p>
            )}
          </div>
          {live && quiz.accessCode ? (
            <div className="flex flex-wrap items-center gap-5">
              <CodeBubbles code={quiz.accessCode} className="w-58 gap-2!" />
              <QrCode value={link} label={`QR code for ${bareUrl(link)}`} className="h-38 w-38 rounded-2xl" />
            </div>
          ) : null}
        </section>

        <div className="mt-3 -ml-3 flex flex-wrap items-center">
          {live && quiz.accessCode ? (
            <>
              <a
                href={link}
                target="_blank"
                rel="noopener"
                className="px-3 font-medium break-all underline underline-offset-4"
              >
                {bareUrl(link)}
              </a>
              <CopyButton text={link} label="Copy link" />
              <CopyButton text={quiz.accessCode} label="Copy code" />
            </>
          ) : null}
          <button
            type="button"
            className="btn btn-quiet"
            aria-expanded={showKey}
            onClick={() => setShowKey(!showKey)}
          >
            {showKey ? 'Hide the answer key' : 'Show the answer key'}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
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
            <button type="button" className="btn btn-quiet" onClick={() => setDialog('delete')}>
              Delete quiz
            </button>
          ) : null}
        </div>
        {notice || duplicating.error || savingTemplate.error ? (
          <p role="status" className="notice mt-3" data-tone={notice ? undefined : 'error'}>
            {notice ?? errorMessage(duplicating.error ?? savingTemplate.error)}
          </p>
        ) : null}
        {showKey ? <KeyPreview questions={quiz.questions} className="mt-3" /> : null}
      </div>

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
