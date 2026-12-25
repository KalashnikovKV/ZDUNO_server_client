import { useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate } from 'react-router-dom';
import {
  errorCode,
  errorDetails,
  errorMessage,
  errorStatus,
  useDeleteQuizMutation,
  usePublishQuizMutation,
  useSaveAsTemplateMutation,
  useSaveQuestionsMutation,
  useUpdateQuizMutation,
  type QuestionType,
  type QuizDetail,
} from '../api/api';
import {
  blankQuestion,
  cleanQuestions,
  MAX_QUESTIONS,
  move,
  newKey,
  problemsOf,
  questionIndexOf,
  withKeys,
  type DraftQuestion,
} from '../lib/editor';
import { clip, duration, PASS_MARKS, plural, pointsToPass, TIME_LIMITS } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusStamp } from '../ui/StatusStamp';
import { QuestionEditor } from './QuestionEditor';

interface Draft {
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  questions: DraftQuestion[];
}

interface Snapshot {
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  questions: unknown[];
}

/** A newer version from a colleague (412) or a quiz they published meanwhile (409 quiz_locked). */
const isConflict = (error: Parameters<typeof errorStatus>[0]) =>
  errorStatus(error) === 412 || (errorStatus(error) === 409 && errorCode(error) === 'quiz_locked');

const snapshot = (draft: Draft) =>
  JSON.stringify({
    title: draft.title.trim(),
    description: draft.description.trim(),
    timeLimitSeconds: draft.timeLimitSeconds,
    passPercent: draft.passPercent,
    questions: cleanQuestions(draft.questions),
  });

/** The answer-key editor of a draft quiz. Nothing reaches the server until Save. */
const FIELD_NAMES: Readonly<Record<string, string>> = {
  title: 'Title',
  description: 'Description',
  timeLimitSeconds: 'Time limit',
  passPercent: 'Pass mark',
};

export function Editor({
  quiz,
  onReload,
  onPublished,
}: {
  quiz: QuizDetail;
  onReload: () => Promise<void>;
  /** Called once the server has published the quiz, before the page shows it live. */
  onPublished?: () => void;
}) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(() => ({
    title: quiz.title,
    description: quiz.description,
    timeLimitSeconds: quiz.timeLimitSeconds,
    passPercent: quiz.passPercent,
    questions: withKeys(quiz.questions),
  }));
  const [saved, setSaved] = useState(() => snapshot(draft));
  const [showProblems, setShowProblems] = useState(false);
  // Questions that existed when Save or Publish was refused; a question added later is not
  // marked red before the next attempt.
  const [checkedKeys, setCheckedKeys] = useState<ReadonlySet<string>>(new Set());
  const [revealCount, setRevealCount] = useState(0);
  const sheetRef = useRef<HTMLElement>(null);
  const wide = useMediaQuery('(min-width: 64rem)');
  const [dialog, setDialog] = useState<'publish' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The question deleted last, so Undo can put it back where it was.
  const [deleted, setDeleted] = useState<{ question: DraftQuestion; index: number } | null>(null);
  // Where focus goes once the list has changed under it: the button pressed may have moved or
  // gone, and focus must not fall back to the top of the page.
  const focusNext = useRef<{ key: string; on: 'up' | 'down' | 'prompt' } | 'add' | 'undo' | null>(null);
  // Said by a screen reader after a change that is only seen: a question moved.
  const [announcement, setAnnouncement] = useState('');

  const [updateQuiz, updating] = useUpdateQuizMutation();
  const [saveQuestions, savingQuestions] = useSaveQuestionsMutation();
  const [publish, publishing] = usePublishQuizMutation();
  const [remove, removing] = useDeleteQuizMutation();
  const [saveAsTemplate, savingTemplate] = useSaveAsTemplateMutation();

  const dirty = snapshot(draft) !== saved;
  const saving = updating.isLoading || savingQuestions.isLoading;
  const saveError = updating.error ?? savingQuestions.error;
  const maxScore = draft.questions.reduce((sum, q) => sum + (Number.isInteger(q.points) ? q.points : 0), 0);
  const unfinished = draft.questions.filter((q) => problemsOf(q).length > 0).length;

  // The server names questions by position in the list that was sent. Positions change when
  // questions move, so its messages are pinned to the keys of the questions as they were sent.
  const [sentKeys, setSentKeys] = useState<readonly string[]>([]);
  const serverProblems = useMemo(() => {
    const byQuestion = new Map<string, string[]>();
    for (const detail of errorDetails(savingQuestions.error)) {
      const index = questionIndexOf(detail.path);
      const key = index === null ? undefined : sentKeys[index];
      if (key) byQuestion.set(key, [...(byQuestion.get(key) ?? []), detail.message]);
    }
    return byQuestion;
  }, [savingQuestions.error, sentKeys]);
  // Problems with the title, description or time limit, or with the list as a whole: no
  // question shows them, so the side panel does.
  const otherProblems = [
    ...errorDetails(updating.error),
    ...errorDetails(savingQuestions.error).filter((detail) => questionIndexOf(detail.path) === null),
  ].map((detail) => `${FIELD_NAMES[detail.path] ?? 'Questions'}: ${detail.message}`);
  // Set once a delete succeeded, so the unsaved-changes guard lets the page go.
  const leaving = useRef(false);
  // The server's version this draft is based on; saves send it so a colleague's newer save is
  // not overwritten (412 draft_changed).
  const version = useRef(quiz.updatedAt);
  const [reloading, setReloading] = useState(false);
  // Saving or publishing found a newer version from a colleague (412), or the quiz a colleague
  // published meanwhile (409 quiz_locked): either way the editor offers the server's version.
  const conflictError = isConflict(publishing.error) ? publishing.error : saveError;
  const changedElsewhere = isConflict(conflictError);
  const publishedElsewhere = changedElsewhere && errorCode(conflictError) === 'quiz_locked';

  /** Marks what blocks saving and brings the first problem into view. */
  function revealProblems() {
    setShowProblems(true);
    setCheckedKeys(new Set(draft.questions.map((q) => q.key)));
    setRevealCount((count) => count + 1);
  }

  useEffect(() => {
    if (!revealCount) return;
    const sheet = sheetRef.current;
    const title = sheet?.querySelector<HTMLElement>('#quiz-title[aria-invalid="true"]');
    const question = sheet?.querySelector<HTMLElement>('[data-problems]');
    const target = title ?? question;
    if (!target) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    (title ?? question?.querySelector<HTMLElement>('[data-problem-list]'))?.focus({ preventScroll: true });
  }, [revealCount]);

  // Leaving with unsaved changes: ask inside the app, and let the browser ask on reload or close.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setQuestions = (update: (questions: DraftQuestion[]) => DraftQuestion[]) =>
    setDraft((current) => ({ ...current, questions: update(current.questions) }));

  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    const sheet = sheetRef.current;
    if (next === 'add') {
      sheet?.querySelector<HTMLElement>('[data-add-question] button:not(:disabled)')?.focus();
      return;
    }
    if (next === 'undo') {
      // The Undo button sits beside the sheet on wide screens, in the bottom bar on phones.
      sheet?.parentElement?.querySelector<HTMLElement>('[data-undo]')?.focus();
      return;
    }
    const item = sheet?.querySelector<HTMLElement>(`li[data-key="${next.key}"]`);
    if (!item) return;
    if (next.on === 'prompt') {
      item.querySelector<HTMLElement>('[data-prompt]')?.focus();
      return;
    }
    // At the top or bottom of the list the pressed button is disabled: take the other one.
    const pressed = item.querySelector<HTMLButtonElement>(`[data-move="${next.on}"]`);
    const other = item.querySelector<HTMLButtonElement>(`[data-move="${next.on === 'up' ? 'down' : 'up'}"]`);
    (pressed && !pressed.disabled ? pressed : other)?.focus();
  }, [draft.questions]);

  function deleteQuestion(index: number) {
    const question = draft.questions[index];
    if (!question) return;
    // Focus goes to Undo, right where the deletion is reported: one key brings the question back.
    focusNext.current = 'undo';
    setDeleted({ question, index });
    setQuestions((qs) => qs.filter((q) => q.key !== question.key));
  }

  const full = draft.questions.length >= MAX_QUESTIONS;

  function undoDelete() {
    if (!deleted || full) return;
    const { question, index } = deleted;
    focusNext.current = { key: question.key, on: 'prompt' };
    setDeleted(null);
    setQuestions((qs) => [...qs.slice(0, index), question, ...qs.slice(index)]);
  }

  /** Saves what changed. Returns false if something must be fixed first. */
  async function save(): Promise<boolean> {
    setNotice(null);
    // An error from an earlier save must not outlive it (nor hide a conflict found later).
    updating.reset();
    savingQuestions.reset();
    if (!draft.title.trim() || unfinished) {
      revealProblems();
      return false;
    }
    const current = snapshot(draft);
    const before = JSON.parse(saved) as Snapshot;
    const now = JSON.parse(current) as Snapshot;
    try {
      if (
        before.title !== now.title ||
        before.description !== now.description ||
        before.timeLimitSeconds !== now.timeLimitSeconds ||
        before.passPercent !== now.passPercent
      ) {
        const updated = await updateQuiz({
          id: quiz.id,
          title: draft.title.trim(),
          description: draft.description.trim(),
          timeLimitSeconds: draft.timeLimitSeconds,
          passPercent: draft.passPercent,
          baseVersion: version.current,
        }).unwrap();
        version.current = updated.updatedAt;
      }
      if (JSON.stringify(before.questions) !== JSON.stringify(now.questions)) {
        setSentKeys(draft.questions.map((question) => question.key));
        const updated = await saveQuestions({
          id: quiz.id,
          questions: cleanQuestions(draft.questions),
          baseVersion: version.current,
        }).unwrap();
        version.current = updated.updatedAt;
      }
      setSaved(current);
      setShowProblems(false);
      setDeleted(null);
      return true;
    } catch {
      revealProblems();
      return false;
    }
  }

  async function onPublish() {
    if (dirty && !(await save())) {
      setDialog(null);
      return;
    }
    try {
      await publish({ id: quiz.id, baseVersion: version.current }).unwrap();
      setDialog(null);
      onPublished?.();
    } catch (error) {
      // A colleague's newer version: the notice beside the draft offers to load it. Other
      // problems are shown in the dialog.
      if (isConflict(error as Parameters<typeof errorStatus>[0])) setDialog(null);
    }
  }

  // Save and Publish: in the side column on wide screens, in a bar stuck to the bottom of the
  // sheet on phones, so they never sit below a long list of questions.
  const actions = (
    <>
      <p className={`text-sm text-graphite-soft ${wide ? 'mt-4' : ''}`} role="status">
        {saving ? 'Saving…' : dirty ? 'You have unsaved changes.' : 'All changes are saved.'}
      </p>
      {showProblems && (unfinished || !draft.title.trim()) ? (
        <div className="notice mt-3 text-sm" data-tone="error">
          <p>
            {!draft.title.trim()
              ? 'Give the quiz a title first.'
              : `Finish ${plural(unfinished, 'question')} first: the problems are listed under ${unfinished === 1 ? 'it' : 'each one'}.`}
          </p>
          <button
            type="button"
            className="btn btn-quiet mt-1 -ml-2 min-h-0 px-2 py-1"
            onClick={revealProblems}
          >
            Show me
          </button>
        </div>
      ) : null}
      {changedElsewhere ? (
        <div role="alert" className="notice mt-3 text-sm" data-tone="error">
          <p>
            {publishedElsewhere
              ? 'A colleague published this quiz meanwhile, so it can no longer be edited.'
              : errorMessage(conflictError)}
          </p>
          <button
            type="button"
            className="btn btn-quiet mt-1 -ml-2 min-h-0 px-2 py-1"
            disabled={reloading}
            onClick={() => {
              // The editor starts again from their version (a remount, not a navigation).
              setReloading(true);
              void onReload().finally(() => setReloading(false));
            }}
          >
            {reloading
              ? 'Loading…'
              : publishedElsewhere
                ? 'Open the published quiz'
                : 'Load the other version'}
          </button>
        </div>
      ) : saveError && !errorDetails(saveError).length ? (
        <p role="alert" className="notice mt-3 text-sm" data-tone="error">
          {errorMessage(saveError)}
        </p>
      ) : otherProblems.length ? (
        <div role="alert" className="notice mt-3 text-sm" data-tone="error">
          {otherProblems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="notice mt-3 text-sm">
          {notice}
        </p>
      ) : null}
      <div role="status">
        {deleted ? (
          <div className="notice mt-3 text-sm">
            <p>
              Question {deleted.index + 1} deleted
              {deleted.question.prompt.trim() ? `: “${clip(deleted.question.prompt.trim())}”` : ''}.
            </p>
            {full ? (
              <p className="text-graphite-soft">
                The quiz has {MAX_QUESTIONS} questions, the most it can hold: delete one to bring this back.
              </p>
            ) : (
              <button
                type="button"
                className="btn btn-quiet mt-1 -ml-2 min-h-0 px-2 py-1"
                data-undo
                onClick={undoDelete}
              >
                Undo
              </button>
            )}
          </div>
        ) : null}
      </div>
      <div className={`grid gap-2 ${wide ? 'mt-4' : 'mt-2 grid-cols-2'}`}>
        <button
          type="button"
          className="btn btn-secondary"
          // aria-disabled, not disabled: a disabled button drops focus to the page once it saved.
          aria-disabled={!dirty || saving}
          onClick={() => {
            if (dirty && !saving) void save();
          }}
        >
          Save draft
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || draft.questions.length === 0}
          aria-describedby={draft.questions.length === 0 ? 'publish-hint' : undefined}
          onClick={() => {
            if (unfinished || !draft.title.trim()) revealProblems();
            else setDialog('publish');
          }}
        >
          Publish
        </button>
      </div>
      {draft.questions.length === 0 ? (
        <p id="publish-hint" className="mt-2 text-sm text-graphite-soft">
          Add a question to publish.
        </p>
      ) : null}
    </>
  );

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <section ref={sheetRef} className="group/editor sheet" aria-label="Quiz editor">
        <header className="border-b-2 border-graphite px-5 pb-5 pt-6 sm:px-8">
          <p role="status" className="sr-only">
            {announcement}
          </p>
          {/* The visible title is an input; the page still needs a heading to navigate by. */}
          <h1 className="sr-only">Draft: {draft.title.trim() || 'Untitled quiz'}</h1>
          <div className="flex items-center gap-3">
            <StatusStamp status="draft" />
            <span className="text-sm text-graphite-soft">Participants cannot see a draft.</span>
          </div>
          <label htmlFor="quiz-title" className="sr-only">
            Title
          </label>
          {/* A one-line field that wraps: a long title stays readable on a phone instead of being cut. */}
          <textarea
            id="quiz-title"
            rows={1}
            className="mt-3 block w-full resize-none border-0 border-b-2 border-form-line bg-transparent pb-1 text-[1.75rem] leading-tight font-[650] [field-sizing:content] [font-stretch:82%] focus-visible:border-graphite focus-visible:outline-none sm:text-[2.375rem]"
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value.replace(/\s*\n\s*/g, ' ') })}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.preventDefault();
            }}
            maxLength={120}
            placeholder="Quiz title"
            aria-invalid={showProblems && !draft.title.trim() ? true : undefined}
          />
          {showProblems && !draft.title.trim() ? (
            <p className="mt-1 text-sm text-pen">Give the quiz a title.</p>
          ) : null}
          <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_11rem]">
            <div>
              <label htmlFor="quiz-description" className="label mb-1">
                Description for participants
              </label>
              <textarea
                id="quiz-description"
                className="input min-h-[4.5rem] resize-y"
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                maxLength={1000}
                rows={2}
                placeholder="What the quiz is about, in one or two sentences"
              />
            </div>
            <div className="grid content-start gap-3">
              <div>
                <label htmlFor="quiz-limit" className="label mb-1">
                  Time limit for the whole quiz
                </label>
                <select
                  id="quiz-limit"
                  className="input"
                  value={draft.timeLimitSeconds}
                  onChange={(event) => setDraft({ ...draft, timeLimitSeconds: Number(event.target.value) })}
                >
                  {[...new Set([...TIME_LIMITS, draft.timeLimitSeconds])]
                    .sort((a, b) => a - b)
                    .map((seconds) => (
                      <option key={seconds} value={seconds}>
                        {duration(seconds)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label htmlFor="quiz-pass" className="label mb-1">
                  Pass mark
                </label>
                <select
                  id="quiz-pass"
                  className="input"
                  value={draft.passPercent ?? ''}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      passPercent: event.target.value === '' ? null : Number(event.target.value),
                    })
                  }
                  aria-describedby="quiz-pass-hint"
                >
                  <option value="">None</option>
                  {[...new Set([...PASS_MARKS, ...(draft.passPercent === null ? [] : [draft.passPercent])])]
                    .sort((a, b) => a - b)
                    .map((percent) => (
                      <option key={percent} value={percent}>
                        {percent}%
                      </option>
                    ))}
                </select>
                <p id="quiz-pass-hint" className="mt-1 text-sm text-graphite-soft">
                  {draft.passPercent === null
                    ? 'No pass mark: participants see only their score.'
                    : maxScore > 0
                      ? `Pass with ${pointsToPass(draft.passPercent, maxScore)} of ${maxScore} points.`
                      : 'Add questions to see the points needed.'}
                </p>
              </div>
            </div>
          </div>
        </header>

        {draft.questions.length === 0 ? (
          <div className="px-5 py-10 sm:px-8">
            <h2 className="text-2xl">No questions yet</h2>
            <p className="text-graphite-soft">
              Add the first one below. Fill the correct answers in as you go: that is the answer key.
            </p>
          </div>
        ) : (
          <ol aria-label="Questions">
            {draft.questions.map((question, index) => (
              <QuestionEditor
                key={question.key}
                number={index + 1}
                total={draft.questions.length}
                question={question}
                showProblems={showProblems && checkedKeys.has(question.key)}
                serverProblems={serverProblems.get(question.key) ?? []}
                onChange={(next) => setQuestions((qs) => qs.map((q, i) => (i === index ? next : q)))}
                onMove={(direction) => {
                  focusNext.current = { key: question.key, on: direction < 0 ? 'up' : 'down' };
                  setAnnouncement(
                    `Question moved to position ${index + direction + 1} of ${draft.questions.length}.`,
                  );
                  setQuestions((qs) => move(qs, index, index + direction));
                }}
                onDuplicate={() => {
                  const copy = { ...question, key: newKey() };
                  focusNext.current = { key: copy.key, on: 'prompt' };
                  setQuestions((qs) => [...qs.slice(0, index + 1), copy, ...qs.slice(index + 1)]);
                }}
                onRemove={() => deleteQuestion(index)}
              />
            ))}
          </ol>
        )}

        <footer
          role="group"
          aria-labelledby="add-question-label"
          data-add-question
          className="flex flex-wrap items-center gap-2 border-t-2 border-graphite px-5 py-5 sm:px-8"
        >
          <span id="add-question-label" className="label mr-2">
            Add a question
          </span>
          {(
            [
              ['single', 'One answer'],
              ['multiple', 'Several answers'],
              ['text', 'Typed answer'],
            ] as [QuestionType, string][]
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              className="btn btn-secondary"
              disabled={draft.questions.length >= MAX_QUESTIONS}
              onClick={() => {
                const added = blankQuestion(type);
                focusNext.current = { key: added.key, on: 'prompt' };
                setQuestions((qs) => [...qs, added]);
              }}
            >
              {label}
            </button>
          ))}
        </footer>
        {wide ? null : (
          // Sticky at the bottom of the screen, except where it would hide the field being typed in:
          // while the phone keyboard is up (a field has focus) and on short screens (landscape).
          <div
            data-action-bar
            className="sticky bottom-0 z-10 border-t-2 border-graphite bg-sheet px-5 py-2 sm:px-8 sm:py-3 group-has-[textarea:focus,input:focus]/editor:static [@media(max-height:500px)]:static [@media(max-height:500px)]:py-2"
          >
            {actions}
          </div>
        )}
      </section>

      <aside className="sheet p-5 lg:sticky lg:top-6" aria-label="Save and publish">
        <dl className="grid grid-cols-3 gap-2 lg:grid-cols-1">
          <div>
            <dt className="label">Questions</dt>
            <dd className="condensed tabular text-2xl font-semibold">{draft.questions.length}</dd>
          </div>
          <div>
            <dt className="label">Points</dt>
            <dd className="condensed tabular text-2xl font-semibold">{maxScore}</dd>
          </div>
          <div>
            <dt className="label">Unfinished</dt>
            <dd className={`condensed tabular text-2xl font-semibold ${unfinished ? 'text-pen' : ''}`}>
              {unfinished}
            </dd>
          </div>
        </dl>
        {wide ? actions : null}
        <div className="mt-5 grid gap-1 border-t border-form-line pt-4">
          <button
            type="button"
            className="btn btn-quiet justify-start"
            disabled={dirty || savingTemplate.isLoading || draft.questions.length === 0}
            title={dirty ? 'Save the draft first' : undefined}
            onClick={() => {
              void saveAsTemplate(quiz.id)
                .unwrap()
                .then(() => setNotice('Saved as a template for your company.'))
                .catch(() => setNotice(null));
            }}
          >
            Save as template
          </button>
          <button
            type="button"
            className="btn btn-quiet justify-start row-action"
            onClick={() => setDialog('delete')}
          >
            Delete draft
          </button>
        </div>
      </aside>

      <ConfirmDialog
        open={dialog === 'publish'}
        title="Publish this quiz?"
        confirmLabel="Publish and get the code"
        busy={publishing.isLoading || saving}
        error={publishing.error && !isConflict(publishing.error) ? errorMessage(publishing.error) : undefined}
        onCancel={() => setDialog(null)}
        onConfirm={() => void onPublish()}
      >
        Participants join with a six-character code. After publishing the questions are locked; to change them
        later, duplicate the quiz.
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'delete'}
        title="Delete this draft?"
        confirmLabel="Delete draft"
        tone="danger"
        busy={removing.isLoading}
        error={removing.error ? errorMessage(removing.error) : undefined}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          // The draft counts as unsaved until the server has really deleted it.
          void remove(quiz.id)
            .unwrap()
            .then(() => {
              leaving.current = true;
              return navigate('/quizzes', { replace: true });
            })
            .catch(() => undefined);
        }}
      >
        “{draft.title || 'Untitled'}” and its {plural(draft.questions.length, 'question')} will be gone for
        good.
      </ConfirmDialog>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        confirmLabel="Leave without saving"
        tone="danger"
        onCancel={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        The changes since the last save will be lost.
      </ConfirmDialog>
    </div>
  );
}
