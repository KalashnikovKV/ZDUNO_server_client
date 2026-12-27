import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useBlocker, useNavigate } from 'react-router-dom';
import { useDeleteQuizMutation } from '../api/api';
import { errorMessage } from '../api/errors';
import type { QuizDetail } from '../api/types';
import { useDraftEditor } from '../lib/draftEditor';
import { QUESTION_TYPES } from '../lib/editor';
import { answersCanLeak } from '../lib/feedback';
import { useFormCheck } from '../lib/formCheck';
import { duration, plural } from '../lib/format';
import { useMediaQuery } from '../lib/media';
import { useProblemReveal } from '../lib/problemReveal';
import { useQuestionList } from '../lib/questionList';
import { useTemplateSaver } from '../lib/templateSaver';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusDot } from '../ui/StatusDot';
import { EditorMessages } from './EditorMessages';
import { PhonePreview } from './PhonePreview';
import { QuestionEditor } from './QuestionEditor';
import { QuestionNav } from './QuestionNav';
import { QuizSettings } from './QuizSettings';

/**
 * The answer-key editor of a draft quiz. Nothing reaches the server until Save. The draft and its
 * requests live in lib/draftEditor.ts, the list of questions in lib/questionList.ts.
 */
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
  const sheetRef = useRef<HTMLElement>(null);
  const editor = useDraftEditor(quiz);
  const { draft, change, dirty } = editor;
  const list = useQuestionList(draft.questions, editor.setQuestions, sheetRef);
  const { open } = list;
  const problems = useProblemReveal(sheetRef, list.show);
  const template = useTemplateSaver(quiz.id);
  const [remove, removing] = useDeleteQuizMutation();
  // On a wide screen one question is open beside the list of all of them; on a phone they stand
  // one under another. All stay mounted, so nothing typed is lost and problems can be found.
  const wide = useMediaQuery('(min-width: 64rem)');
  const withPreview = useMediaQuery('(min-width: 80rem)', false);
  const [settingsOpen, setSettingsOpen] = useState(quiz.questions.length === 0);
  const [dialog, setDialog] = useState<'publish' | 'delete' | null>(null);
  const idForm = useRef<HTMLFormElement>(null);
  const idCheck = useFormCheck();
  const idLabelProblem = idCheck.problems['quiz-id-label'] ?? editor.refusals.idLabel;
  // The words about the ID field are under it: the settings unfold to show them.
  const showSettings = settingsOpen || Boolean(idLabelProblem);
  // Set once a delete succeeded, so the unsaved-changes guard lets the page go.
  const leaving = useRef(false);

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

  const revealProblems = () => problems.reveal(draft.questions.map((question) => question.key));

  /** Nothing is missing that Save and Publish need; otherwise the page shows what is. */
  function ready() {
    if (editor.untitled || editor.unfinished.size > 0) {
      revealProblems();
      return false;
    }
    if (!draft.askId || !idForm.current) return true;
    // A folded field cannot take focus: unfold the settings before checking it.
    if (!draft.idLabel.trim()) flushSync(() => setSettingsOpen(true));
    return idCheck.check(idForm.current);
  }

  /** Saves what changed. Returns false if something must be fixed first. */
  async function save(): Promise<boolean> {
    template.reset();
    editor.forgetSaveErrors();
    if (!ready()) return false;
    if (!(await editor.send())) {
      revealProblems();
      return false;
    }
    problems.hide();
    list.forgetDeleted();
    return true;
  }

  async function onPublish() {
    if (dirty && !(await save())) {
      setDialog(null);
      return;
    }
    const outcome = await editor.publish();
    // A colleague's newer version: the notice under the title offers to load it. Other problems
    // are shown in the dialog.
    if (outcome !== 'refused') setDialog(null);
    if (outcome === 'published') onPublished?.();
  }

  // What has to be said about saving. On a phone it stands in the bar at the bottom of the screen
  // together with the buttons, so neither sits below a long list of questions.
  const saveState = (
    <p className="text-small text-ink-soft" role="status">
      {editor.saving ? 'Saving…' : dirty ? 'You have unsaved changes.' : 'All changes are saved.'}
    </p>
  );
  const messages = (
    <EditorMessages
      editor={editor}
      list={list}
      template={template}
      revealed={problems.shown}
      onReveal={revealProblems}
      onReload={onReload}
    />
  );
  const buttons = (
    <>
      <div className={wide ? 'flex flex-wrap gap-3' : 'mt-2 grid grid-cols-2 gap-2'}>
        <button
          type="button"
          className="btn btn-secondary"
          // aria-disabled, not disabled: a disabled button drops focus to the page once it saved.
          aria-disabled={!dirty || editor.saving}
          onClick={() => {
            if (dirty && !editor.saving) void save();
          }}
        >
          Save draft
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={editor.saving || draft.questions.length === 0}
          aria-describedby={draft.questions.length === 0 ? 'publish-hint' : undefined}
          onClick={() => {
            if (ready()) setDialog('publish');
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

  return (
    <div>
      <section ref={sheetRef} className="group/editor" aria-label="Quiz editor">
        <header>
          <p role="status" className="sr-only">
            {list.announcement}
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
                onChange={(event) => change({ title: event.target.value.replace(/\s*\n\s*/g, ' ') })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
                maxLength={120}
                placeholder="Quiz title"
                aria-invalid={problems.shown && editor.untitled ? true : undefined}
              />
              {problems.shown && editor.untitled ? (
                <p className="mt-1 text-small font-medium text-wrong">Give the quiz a title.</p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
                <StatusDot status="draft" />
                <span>
                  {plural(draft.questions.length, 'question')}, {plural(editor.maxScore, 'point')}
                  {editor.unfinished.size > 0 ? `, ${editor.unfinished.size} unfinished` : ''}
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
            <QuizSettings
              editor={editor}
              idFormRef={idForm}
              idLabelProblem={idLabelProblem}
              onIdFormChange={idCheck.clear}
            />
          </div>
        </header>

        {editor.fromTemplateAsIs ? (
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
              wide
                ? `mt-6 grid items-start gap-7 ${withPreview ? 'grid-cols-[14rem_minmax(0,1fr)_15rem]' : 'grid-cols-[14rem_minmax(0,1fr)]'}`
                : 'mt-4'
            }
          >
            {wide ? (
              <QuestionNav
                questions={draft.questions}
                openKey={open?.key}
                unfinished={editor.unfinished}
                onOpen={list.show}
              />
            ) : null}
            <ol aria-label="Questions" className="min-w-0">
              {draft.questions.map((question, index) => (
                <QuestionEditor
                  key={question.key}
                  number={index + 1}
                  total={draft.questions.length}
                  hidden={wide && question.key !== open?.key}
                  question={question}
                  showProblems={problems.isChecked(question.key)}
                  serverProblems={editor.refusals.byQuestion.get(question.key) ?? []}
                  onChange={list.change}
                  onMove={(direction) => list.move(question, index, direction)}
                  onDuplicate={() => list.duplicate(question, index)}
                  onRemove={() => list.remove(question, index)}
                />
              ))}
            </ol>
            {withPreview && open ? <PhonePreview question={open} seconds={draft.timeLimitSeconds} /> : null}
          </div>
        )}

        <footer
          role="group"
          aria-labelledby="add-question-label"
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-line py-5"
        >
          <span id="add-question-label" className="label mr-2">
            Add a question
          </span>
          {QUESTION_TYPES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className="btn btn-secondary"
              disabled={list.full}
              onClick={() => list.add(value)}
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
          disabled={dirty || template.saving || draft.questions.length === 0}
          title={dirty ? 'Save the draft first' : undefined}
          onClick={template.save}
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
        busy={editor.publishing || editor.saving}
        error={editor.publishError}
        onCancel={() => setDialog(null)}
        onConfirm={() => void onPublish()}
      >
        <p>
          Participants join with a six-character code. After publishing the questions are locked; to change
          them later, duplicate the quiz.
        </p>
        {answersCanLeak(draft.feedback, draft.passPercent) ? (
          <p className="notice mt-3 text-small">
            People see each mark as soon as they answer, so people can learn the answers by starting again.
            For a test with a pass mark, cancel and choose “Everything after you close the quiz”, or at least
            “Score only, when they hand in”.
          </p>
        ) : null}
        {editor.fromTemplateAsIs ? (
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
