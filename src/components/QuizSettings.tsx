import { useState, type FormEventHandler, type RefObject } from 'react';
import { ID_LABEL_MAX } from '../api/types';
import { withPassMark } from '../lib/draft';
import type { DraftEditor } from '../lib/draftEditor';
import { answersCanLeak, FEEDBACK_OPTIONS } from '../lib/feedback';
import { duration, PASS_MARKS, pointsToPass, TIME_LIMITS } from '../lib/format';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';
import { Field } from '../ui/Field';

/** The settings of a draft: description, time, pass mark, when marks appear, who is answering. */
export function QuizSettings({
  editor,
  idFormRef,
  idLabelProblem,
  onIdFormChange,
}: {
  editor: DraftEditor;
  /** The ID label is a small form of its own, checked like the other forms of the panel. */
  idFormRef: RefObject<HTMLFormElement | null>;
  idLabelProblem?: string;
  onIdFormChange: FormEventHandler<HTMLFormElement>;
}) {
  const { draft, change, maxScore } = editor;
  // The organizer chose when marks appear; until then a first pass mark may change it for them.
  const [feedbackTouched, setFeedbackTouched] = useState(false);
  const [feedbackSwitched, setFeedbackSwitched] = useState(false);

  function changePassMark(passPercent: number | null) {
    const next = withPassMark(draft, passPercent, feedbackTouched);
    if (next.feedback !== draft.feedback) setFeedbackSwitched(true);
    change({ passPercent: next.passPercent, feedback: next.feedback });
  }

  return (
    <>
      <div className="mt-2 grid gap-4 sm:grid-cols-[1fr_13rem]">
        <div>
          <label htmlFor="quiz-description" className="label mb-1">
            Description for participants
          </label>
          <textarea
            id="quiz-description"
            className="input min-h-[4.5rem] resize-y"
            value={draft.description}
            onChange={(event) => change({ description: event.target.value })}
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
              onChange={(event) => change({ timeLimitSeconds: Number(event.target.value) })}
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
              change({ feedback });
            }}
          />
          {/* Always there, so the change made for them is read out when it happens. */}
          <p role="status" className="mt-2 text-small text-ink empty:hidden">
            {feedbackSwitched && draft.feedback === 'after_close' && draft.passPercent !== null
              ? 'With a pass mark, score and marks now show only after you close the quiz, so nobody can work out the answers on spare sheets.'
              : null}
          </p>
          {answersCanLeak(draft.feedback, draft.passPercent) ? (
            <p className="notice mt-2 text-small">
              With a pass mark and marks after each answer, people can learn the answers by starting again.
            </p>
          ) : null}
        </div>
        <form
          ref={idFormRef}
          noValidate
          onChange={onIdFormChange}
          onSubmit={(event) => event.preventDefault()}
        >
          <fieldset>
            <legend className="label mb-1.5">Who is answering</legend>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl py-1 pr-1.5 pointer-coarse:min-h-11">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={draft.askId}
                onChange={(event) => change({ askId: event.target.checked })}
                aria-describedby="quiz-ask-id-hint"
              />
              <span
                className="bubble shrink-0 [--bubble-size:1.25rem] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                data-shape="square"
                data-marked={draft.askId || undefined}
                aria-hidden="true"
              />
              <span className={draft.askId ? 'font-medium' : ''}>Ask for an ID as well as the name</span>
            </label>
            <p id="quiz-ask-id-hint" className="-mt-0.5 pl-7 text-small text-ink-soft">
              People type it under their name. Two people with the same name are then told apart, and the
              results match your records.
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
                    editor.forgetSettingsError();
                    change({ idLabel: event.target.value });
                  }}
                  maxLength={ID_LABEL_MAX}
                  required
                />
              </Field>
            ) : null}
          </fieldset>
        </form>
      </div>
    </>
  );
}
