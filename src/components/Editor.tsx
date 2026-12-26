import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker, useNavigate } from 'react-router-dom';
import {
  errorCode,
  errorDetails,
  errorMessage,
  errorStatus,
  ID_LABEL_MAX,
  useDeleteQuizMutation,
  usePublishQuizMutation,
  useSaveAsTemplateMutation,
  useSaveQuestionsMutation,
  useUpdateQuizMutation,
  type Feedback,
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
import { answersCanLeak, FEEDBACK_OPTIONS } from '../lib/feedback';
import { useFormCheck } from '../lib/formCheck';
import { clip, duration, PASS_MARKS, plural, pointsToPass, TIME_LIMITS } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Field } from '../ui/Field';
import { StatusDot } from '../ui/StatusDot';
import { PhonePreview } from './PhonePreview';
import { QuestionEditor } from './QuestionEditor';

interface Draft {
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  feedback: Feedback;
  /** Ask for an ID under the name; the label is kept while the box is unticked. */
  askId: boolean;
  idLabel: string;
  questions: DraftQuestion[];
}

interface Snapshot {
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  feedback: Feedback;
  participantIdLabel: string | null;
  questions: unknown[];
}

/** What the ID field is called until the organizer names it otherwise. */
const DEFAULT_ID_LABEL = 'Employee number';

/** A newer version from a colleague (412) or a quiz they published meanwhile (409 quiz_locked). */
const isConflict = (error: Parameters<typeof errorStatus>[0]) =>
  errorStatus(error) === 412 || (errorStatus(error) === 409 && errorCode(error) === 'quiz_locked');

const snapshot = (draft: Draft) =>
  JSON.stringify({
    title: draft.title.trim(),
    description: draft.description.trim(),
    timeLimitSeconds: draft.timeLimitSeconds,
    passPercent: draft.passPercent,
    feedback: draft.feedback,
    participantIdLabel: draft.askId ? draft.idLabel.trim() : null,
    questions: cleanQuestions(draft.questions),
  } satisfies Snapshot);

/** The settings sent with PATCH; the questions go separately. */
const SETTINGS = [
  'title',
  'description',
  'timeLimitSeconds',
  'passPercent',
  'feedback',
  'participantIdLabel',
] as const;

/** The answer-key editor of a draft quiz. Nothing reaches the server until Save. */
const FIELD_NAMES: Readonly<Record<string, string>> = {
  title: 'Title',
  description: 'Description',
  timeLimitSeconds: 'Time limit',
  passPercent: 'Pass mark',
  feedback: 'When people see their marks',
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
    feedback: quiz.feedback,
    askId: quiz.participantIdLabel !== null,
    idLabel: quiz.participantIdLabel ?? DEFAULT_ID_LABEL,
    questions: withKeys(quiz.questions),
  }));
  const [saved, setSaved] = useState(() => snapshot(draft));
  const [showProblems, setShowProblems] = useState(false);
  // Questions that existed when Save or Publish was refused; a question added later is not
  // marked red before the next attempt.
  const [checkedKeys, setCheckedKeys] = useState<ReadonlySet<string>>(new Set());
  const [revealCount, setRevealCount] = useState(0);
  const sheetRef = useRef<HTMLElement>(null);
  // On a wide screen one question is open beside the list of all of them; on a phone they stand
  // one under another. All stay mounted, so nothing typed is lost and problems can be found.
  const wide = useMediaQuery('(min-width: 64rem)');
  const oneAtATime = useMediaQuery('(min-width: 64rem)', false);
  const withPreview = useMediaQuery('(min-width: 80rem)', false);
  const [openKey, setOpenKey] = useState(() => draft.questions[0]?.key);
  const [settingsOpen, setSettingsOpen] = useState(quiz.questions.length === 0);
  const [dialog, setDialog] = useState<'publish' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The question deleted last, so Undo can put it back where it was.
  const [deleted, setDeleted] = useState<{ question: DraftQuestion; index: number } | null>(null);
  // Where focus goes once the list has changed under it: the button pressed may have moved or
  // gone, and focus must not fall back to the top of the page.
  const focusNext = useRef<{ key: string; on: 'up' | 'down' | 'prompt' } | 'add' | 'undo' | null>(null);
  // Said by a screen reader after a change that is only seen: a question moved.
  const [announcement, setAnnouncement] = useState('');
  // The organizer chose when marks appear; until then a first pass mark may change it for them.
  const [feedbackTouched, setFeedbackTouched] = useState(false);
  const [feedbackSwitched, setFeedbackSwitched] = useState(false);
  // The ID label is a small form of its own, checked like the other forms of the panel.
  const idForm = useRef<HTMLFormElement>(null);
  const idCheck = useFormCheck();

  const [updateQuiz, updating] = useUpdateQuizMutation();
  const [saveQuestions, savingQuestions] = useSaveQuestionsMutation();
  const [publish, publishing] = usePublishQuizMutation();
  const [remove, removing] = useDeleteQuizMutation();
  const [saveAsTemplate, savingTemplate] = useSaveAsTemplateMutation();

  // A deleted question cannot stay open: the first one takes its place.
  const open = draft.questions.find((q) => q.key === openKey) ?? draft.questions[0];

  const current = snapshot(draft);
  const dirty = current !== saved;
  const savedState = useMemo(() => JSON.parse(saved) as Snapshot, [saved]);
  // The server compared the saved questions with the template; edited since, they may differ.
  const questionsEdited =
    JSON.stringify(cleanQuestions(draft.questions)) !== JSON.stringify(savedState.questions);
  const fromTemplateAsIs = quiz.templateUnchanged && !questionsEdited;
  const leaks = answersCanLeak(draft.feedback, draft.passPercent);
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
  // question shows them, so the messages under the title do.
  const idLabelProblem =
    idCheck.problems['quiz-id-label'] ??
    errorDetails(updating.error).find((detail) => detail.path === 'participantIdLabel')?.message;
  const otherProblems = [
    ...errorDetails(updating.error).filter((detail) => detail.path !== 'participantIdLabel'),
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
    if (!title && question?.dataset.key) {
      const { key } = question.dataset;
      // The question may be behind the open one: it is shown before it takes focus.
      queueMicrotask(() => {
        flushSync(() => setOpenKey(key));
        question.querySelector<HTMLElement>('[data-problem-list]')?.focus();
      });
      if (question.hidden) return;
    }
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
      // The Undo button is under the title on wide screens, in the bottom bar on phones.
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
    setOpenKey((draft.questions[index + 1] ?? draft.questions[index - 1])?.key);
    setDeleted({ question, index });
    setQuestions((qs) => qs.filter((q) => q.key !== question.key));
  }

  const full = draft.questions.length >= MAX_QUESTIONS;

  function undoDelete() {
    if (!deleted || full) return;
    const { question, index } = deleted;
    focusNext.current = { key: question.key, on: 'prompt' };
    setOpenKey(question.key);
    setDeleted(null);
    setQuestions((qs) => [...qs.slice(0, index), question, ...qs.slice(index)]);
  }

  /** The ID label, when asked for, is filled in; otherwise its field says so and takes focus. */
  function idLabelReady() {
    if (!draft.askId || !idForm.current) return true;
    // A folded field cannot take focus: unfold the settings before checking it.
    if (!draft.idLabel.trim()) flushSync(() => setSettingsOpen(true));
    return idCheck.check(idForm.current);
  }

  /**
   * A first pass mark makes a quiz a test, and instant marks would let people learn the answers
   * by starting again: unless the organizer chose otherwise, marks then wait until the quiz closes.
   */
  function changePassMark(passPercent: number | null) {
    const switchFeedback =
      draft.passPercent === null && passPercent !== null && draft.feedback === 'instant' && !feedbackTouched;
    setDraft({ ...draft, passPercent, feedback: switchFeedback ? 'after_close' : draft.feedback });
    if (switchFeedback) setFeedbackSwitched(true);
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
    if (!idLabelReady()) return false;
    const before = savedState;
    const now = JSON.parse(current) as Snapshot;
    try {
      if (SETTINGS.some((field) => before[field] !== now[field])) {
        const updated = await updateQuiz({
          id: quiz.id,
          title: now.title,
          description: now.description,
          timeLimitSeconds: now.timeLimitSeconds,
          passPercent: now.passPercent,
          feedback: now.feedback,
          participantIdLabel: now.participantIdLabel,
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
      // A colleague's newer version: the notice under the title offers to load it. Other
      // problems are shown in the dialog.
      if (isConflict(error as Parameters<typeof errorStatus>[0])) setDialog(null);
    }
  }

  // What has to be said about saving. On a phone it stands in the bar at the bottom of the screen
  // together with the buttons, so neither sits below a long list of questions.
  const saveState = (
    <p className="text-small text-ink-soft" role="status">
      {saving ? 'Saving…' : dirty ? 'You have unsaved changes.' : 'All changes are saved.'}
    </p>
  );
  const messages = (
    <>
      {showProblems && (unfinished || !draft.title.trim()) ? (
        <div className="notice mt-3 text-small" data-tone="error">
          <p>
            {!draft.title.trim()
              ? 'Give the quiz a title first.'
              : `Finish ${plural(unfinished, 'question')} first: the problems are listed under ${unfinished === 1 ? 'it' : 'each one'}.`}
          </p>
          <button type="button" className="btn btn-quiet -ml-3" onClick={revealProblems}>
            Show me
          </button>
        </div>
      ) : null}
      {changedElsewhere ? (
        <div role="alert" className="notice mt-3 text-small" data-tone="error">
          <p>
            {publishedElsewhere
              ? 'A colleague published this quiz meanwhile, so it can no longer be edited.'
              : errorMessage(conflictError)}
          </p>
          <button
            type="button"
            className="btn btn-quiet -ml-3"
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
        <p role="alert" className="notice mt-3 text-small" data-tone="error">
          {errorMessage(saveError)}
        </p>
      ) : otherProblems.length ? (
        <div role="alert" className="notice mt-3 text-small" data-tone="error">
          {otherProblems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      ) : null}
      {notice ? (
        <p role="status" className="notice mt-3 text-small">
          {notice}
        </p>
      ) : null}
      <div role="status">
        {deleted ? (
          <div className="notice mt-3 text-small">
            <p>
              Question {deleted.index + 1} deleted
              {deleted.question.prompt.trim() ? `: “${clip(deleted.question.prompt.trim())}”` : ''}.
            </p>
            {full ? (
              <p className="text-ink-soft">
                The quiz has {MAX_QUESTIONS} questions, the most it can hold: delete one to bring this back.
              </p>
            ) : (
              <button type="button" className="btn btn-quiet -ml-3" data-undo onClick={undoDelete}>
                Undo
              </button>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
  const buttons = (
    <>
      <div className={wide ? 'flex flex-wrap gap-3' : 'mt-2 grid grid-cols-2 gap-2'}>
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
            else if (idLabelReady()) setDialog('publish');
          }}
        >
          Publish
        </button>
      </div>
      {draft.questions.length === 0 ? (
        <p id="publish-hint" className="mt-2 text-small text-ink-soft">
          Add a question to publish.
        </p>
      ) : null}
    </>
  );

  const unfinishedKeys = new Set(draft.questions.filter((q) => problemsOf(q).length > 0).map((q) => q.key));
  // The server's words about the ID field are under it: the settings unfold to show them.
  const showSettings = settingsOpen || Boolean(idLabelProblem);

  return (
    <div>
      <section ref={sheetRef} className="group/editor" aria-label="Quiz editor">
        <header>
          <p role="status" className="sr-only">
            {announcement}
          </p>
          {/* The visible title is an input; the page still needs a heading to navigate by. */}
          <h1 className="sr-only">Draft: {draft.title.trim() || 'Untitled quiz'}</h1>
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="min-w-0 flex-[1_1_22rem]">
              <label htmlFor="quiz-title" className="sr-only">
                Title
              </label>
              {/* A one-line field that wraps: a long title stays readable on a phone instead of being cut. */}
              <textarea
                id="quiz-title"
                rows={1}
                className="block field-sizing-content w-full resize-none border-0 border-b-2 border-line bg-transparent pb-1 text-title font-bold tracking-tight focus-visible:border-ink focus-visible:outline-none"
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value.replace(/\s*\n\s*/g, ' ') })
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
                maxLength={120}
                placeholder="Quiz title"
                aria-invalid={showProblems && !draft.title.trim() ? true : undefined}
              />
              {showProblems && !draft.title.trim() ? (
                <p className="mt-1 text-small font-medium text-wrong">Give the quiz a title.</p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
                <StatusDot status="draft" />
                <span>
                  {plural(draft.questions.length, 'question')}, {plural(maxScore, 'point')}
                  {unfinished > 0 ? `, ${unfinished} unfinished` : ''}
                </span>
                {wide ? saveState : null}
              </div>
            </div>
            {wide ? buttons : null}
          </div>
          {wide ? messages : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-3">
            <button
              type="button"
              className="btn btn-quiet -ml-3"
              aria-expanded={showSettings}
              aria-controls="quiz-settings"
              onClick={() => setSettingsOpen(!showSettings)}
            >
              {showSettings ? 'Hide settings' : 'Settings'}
            </button>
            {showSettings ? null : (
              <span className="text-ink-soft">
                {duration(draft.timeLimitSeconds)} to answer,{' '}
                {draft.passPercent === null ? 'no pass mark' : `pass mark ${draft.passPercent}%`}
                {draft.askId ? `, asks for “${draft.idLabel.trim()}”` : ''}
              </span>
            )}
          </div>
          <div id="quiz-settings" hidden={!showSettings}>
            <div className="mt-2 grid gap-4 sm:grid-cols-[1fr_13rem]">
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
                      changePassMark(event.target.value === '' ? null : Number(event.target.value))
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
                  <p id="quiz-pass-hint" className="mt-1 text-small text-ink-soft">
                    {draft.passPercent === null
                      ? 'No pass mark: participants see only their score.'
                      : maxScore > 0
                        ? `Pass with ${pointsToPass(draft.passPercent, maxScore)} of ${maxScore} points.`
                        : 'Add questions to see the points needed.'}
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-6 grid gap-x-8 gap-y-5 border-b border-line pb-6 md:grid-cols-2">
              <div>
                <ChoiceBubbles
                  legend="When people see their marks"
                  value={draft.feedback}
                  options={FEEDBACK_OPTIONS}
                  onChange={(feedback) => {
                    setFeedbackTouched(true);
                    setFeedbackSwitched(false);
                    setDraft({ ...draft, feedback });
                  }}
                />
                {/* Always there, so the change made for them is read out when it happens. */}
                <p role="status" className="mt-2 text-small text-ink empty:hidden">
                  {feedbackSwitched && draft.feedback === 'after_close' && draft.passPercent !== null
                    ? 'With a pass mark, score and marks now show only after you close the quiz, so nobody can work out the answers on spare sheets.'
                    : null}
                </p>
                {leaks ? (
                  <p className="notice mt-2 text-small">
                    With a pass mark and marks after each answer, people can learn the answers by starting
                    again.
                  </p>
                ) : null}
              </div>
              <form
                ref={idForm}
                noValidate
                onChange={idCheck.clear}
                onSubmit={(event) => event.preventDefault()}
              >
                <fieldset>
                  <legend className="label mb-1.5">Who is answering</legend>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl py-1 pr-1.5 pointer-coarse:min-h-11">
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={draft.askId}
                      onChange={(event) => setDraft({ ...draft, askId: event.target.checked })}
                      aria-describedby="quiz-ask-id-hint"
                    />
                    <span
                      className="bubble shrink-0 [--bubble-size:1.25rem] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                      data-shape="square"
                      data-marked={draft.askId || undefined}
                      aria-hidden="true"
                    />
                    <span className={draft.askId ? 'font-medium' : ''}>
                      Ask for an ID as well as the name
                    </span>
                  </label>
                  <p id="quiz-ask-id-hint" className="-mt-0.5 pl-7 text-small text-ink-soft">
                    People type it under their name. Two people with the same name are then told apart, and
                    the results match your records.
                  </p>
                  {draft.askId ? (
                    <Field
                      id="quiz-id-label"
                      label="Label for the ID field"
                      hint="For example Employee number or Work email."
                      error={idLabelProblem}
                      className="mt-3 pl-7"
                    >
                      <input
                        id="quiz-id-label"
                        className="input"
                        value={draft.idLabel}
                        onChange={(event) => {
                          if (updating.error) updating.reset();
                          setDraft({ ...draft, idLabel: event.target.value });
                        }}
                        maxLength={ID_LABEL_MAX}
                        required
                      />
                    </Field>
                  ) : null}
                </fieldset>
              </form>
            </div>
          </div>
        </header>

        {fromTemplateAsIs ? (
          <div className="notice my-5">
            <p>
              These are the questions of a built-in template, unchanged. Its answers are public, so anyone may
              know them already.
            </p>
            <p className="mt-1 text-small text-ink-soft">
              Change or add a few questions to make the quiz your own. You can still publish it as it is.
            </p>
          </div>
        ) : null}

        {draft.questions.length === 0 ? (
          <div className="py-8">
            <h2 className="text-heading">No questions yet</h2>
            <p className="text-ink-soft">
              Add the first one below. Fill the correct answers in as you go: that is the answer key.
            </p>
          </div>
        ) : (
          <div
            className={
              oneAtATime
                ? `mt-6 grid items-start gap-7 ${withPreview ? 'grid-cols-[14rem_minmax(0,1fr)_15rem]' : 'grid-cols-[14rem_minmax(0,1fr)]'}`
                : 'mt-4'
            }
          >
            {oneAtATime ? (
              <nav aria-label="Questions of the quiz">
                <ol className="-m-1 grid max-h-[32rem] gap-1 overflow-y-auto p-1">
                  {draft.questions.map((question, index) => (
                    <li key={question.key}>
                      <button
                        type="button"
                        className="question-link"
                        aria-current={question.key === open?.key ? 'true' : undefined}
                        onClick={() => setOpenKey(question.key)}
                      >
                        <span className="q-num">{index + 1}</span>{' '}
                        <span className="min-w-0">
                          <span className="line-clamp-2 break-words">
                            {question.prompt.trim() || 'New question'}
                          </span>{' '}
                          {unfinishedKeys.has(question.key) ? (
                            <span className="block text-small font-normal">Not finished</span>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </nav>
            ) : null}
            <ol aria-label="Questions" className="min-w-0">
              {draft.questions.map((question, index) => (
                <QuestionEditor
                  key={question.key}
                  number={index + 1}
                  total={draft.questions.length}
                  hidden={oneAtATime && question.key !== open?.key}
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
                    setOpenKey(copy.key);
                    setQuestions((qs) => [...qs.slice(0, index + 1), copy, ...qs.slice(index + 1)]);
                  }}
                  onRemove={() => deleteQuestion(index)}
                />
              ))}
            </ol>
            {withPreview && open ? <PhonePreview question={open} seconds={draft.timeLimitSeconds} /> : null}
          </div>
        )}

        <footer
          role="group"
          aria-labelledby="add-question-label"
          data-add-question
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-line py-5"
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
                setOpenKey(added.key);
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
            className="sticky bottom-0 z-10 border-t border-line bg-page py-2 sm:py-3 group-has-[textarea:focus,input:focus]/editor:static [@media(max-height:500px)]:static [@media(max-height:500px)]:py-2"
          >
            {saveState}
            {messages}
            {buttons}
          </div>
        )}
      </section>

      <div className="mt-2 flex flex-wrap gap-x-2">
        <button
          type="button"
          className="btn btn-quiet -ml-3"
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
        <button type="button" className="btn btn-quiet" onClick={() => setDialog('delete')}>
          Delete draft
        </button>
      </div>

      <ConfirmDialog
        open={dialog === 'publish'}
        title="Publish this quiz?"
        confirmLabel="Publish and get the code"
        busy={publishing.isLoading || saving}
        error={publishing.error && !isConflict(publishing.error) ? errorMessage(publishing.error) : undefined}
        onCancel={() => setDialog(null)}
        onConfirm={() => void onPublish()}
      >
        <p>
          Participants join with a six-character code. After publishing the questions are locked; to change
          them later, duplicate the quiz.
        </p>
        {leaks ? (
          <p className="notice mt-3 text-small">
            People see each mark as soon as they answer, so people can learn the answers by starting again.
            For a test with a pass mark, cancel and choose “Everything after you close the quiz”, or at least
            “Score only, when they hand in”.
          </p>
        ) : null}
        {fromTemplateAsIs ? (
          <p className="notice mt-3 text-small">
            The questions are a built-in template’s, unchanged: anyone may know the answers. You can publish
            anyway.
          </p>
        ) : null}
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
