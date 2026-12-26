import { useId } from 'react';
import type { QuestionType } from '../api/api';
import {
  changeType,
  MAX_OPTIONS,
  MAX_QUESTIONS,
  problemsOf,
  toggleCorrect,
  type DraftQuestion,
} from '../lib/editor';
import { ChoiceBubbles } from '../ui/ChoiceBubbles';

const LETTERS = 'ABCDEFGHIJ';

const TYPES = [
  { value: 'single', label: 'One answer' },
  { value: 'multiple', label: 'Several answers' },
  { value: 'text', label: 'Typed answer' },
] as const;

interface QuestionEditorProps {
  number: number;
  total: number;
  /** Another question is open: this one stays in the page, unseen. */
  hidden?: boolean;
  question: DraftQuestion;
  /** Show problems: the question existed when Save or Publish was last refused. */
  showProblems: boolean;
  serverProblems: string[];
  onChange: (question: DraftQuestion) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

/** One question of the answer key: the correct options are filled in, as on a teacher's key sheet. */
export function QuestionEditor({
  number,
  total,
  hidden,
  question,
  showProblems,
  serverProblems,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: QuestionEditorProps) {
  const uid = useId();
  const problems = showProblems ? [...problemsOf(question), ...serverProblems] : serverProblems;
  const set = (patch: Partial<DraftQuestion>) => onChange({ ...question, ...patch });

  return (
    <li
      hidden={hidden}
      className="scroll-mt-24 border-t border-line py-6 first:border-t-0 lg:border-t-0 lg:py-0"
      aria-label={`Question ${number}`}
      data-key={question.key}
      data-problems={problems.length ? true : undefined}
    >
      <div className="min-w-0">
        <p className="mb-2 font-semibold lg:sr-only" aria-hidden="true">
          Question {number}
        </p>
        <ChoiceBubbles
          look="segments"
          legend={`Answer type of question ${number}`}
          hideLegend
          value={question.type}
          options={TYPES}
          onChange={(type: QuestionType) => onChange(changeType(question, type))}
        />

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_6.5rem]">
          <div>
            <label htmlFor={`${uid}-prompt`} className="sr-only">
              Question {number}
            </label>
            <textarea
              id={`${uid}-prompt`}
              data-prompt
              className="input min-h-[5.5rem] resize-y text-xl leading-snug font-semibold"
              value={question.prompt}
              onChange={(event) => set({ prompt: event.target.value })}
              maxLength={500}
              rows={2}
              placeholder="Write the question"
            />
          </div>
          <div>
            <label htmlFor={`${uid}-points`} className="label mb-1">
              Points
            </label>
            <input
              id={`${uid}-points`}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              className="input tabular"
              value={Number.isNaN(question.points) ? '' : question.points}
              onChange={(event) => set({ points: event.target.valueAsNumber })}
            />
          </div>
        </div>

        {question.type === 'text' ? (
          <fieldset className="mt-4">
            <legend className="label">Accepted answers</legend>
            <p className="text-small text-ink-soft">
              Case, extra spaces and a final full stop do not matter.
            </p>
            <ul className="mt-2 grid gap-2">
              {question.answers.map((answer, index) => (
                <li key={index} className="flex max-w-xl items-center gap-2">
                  <label htmlFor={`${uid}-answer-${index}`} className="sr-only">
                    Accepted answer {index + 1}
                  </label>
                  <input
                    id={`${uid}-answer-${index}`}
                    className="input"
                    value={answer}
                    maxLength={200}
                    onChange={(event) =>
                      set({ answers: question.answers.map((a, i) => (i === index ? event.target.value : a)) })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-quiet"
                    disabled={question.answers.length === 1}
                    onClick={() => set({ answers: question.answers.filter((_, i) => i !== index) })}
                    aria-label={`Remove accepted answer ${index + 1}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-quiet mt-2 -ml-3"
              disabled={question.answers.length >= 10}
              onClick={() => set({ answers: [...question.answers, ''] })}
            >
              Add another accepted answer
            </button>
          </fieldset>
        ) : (
          <fieldset className="mt-4">
            <legend className="label">
              {question.type === 'single'
                ? 'Options: fill the circle of the correct one'
                : 'Options: fill the square of every correct one'}
            </legend>
            <ul className="mt-2 grid gap-1.5">
              {question.options.map((option, index) => (
                <li key={index} className="flex max-w-2xl items-center gap-2.5">
                  <button
                    type="button"
                    className="bubble cursor-pointer pointer-coarse:[--bubble-size:2.75rem]"
                    data-marked={option.correct || undefined}
                    data-shape={question.type === 'multiple' ? 'square' : undefined}
                    aria-pressed={option.correct}
                    aria-label={`Option ${LETTERS[index]} is correct`}
                    onClick={() => onChange(toggleCorrect(question, index))}
                  >
                    <span>{LETTERS[index]}</span>
                  </button>
                  <label htmlFor={`${uid}-option-${index}`} className="sr-only">
                    Option {LETTERS[index]}
                  </label>
                  <input
                    id={`${uid}-option-${index}`}
                    className="input"
                    value={option.text}
                    maxLength={200}
                    placeholder={`Option ${LETTERS[index]}`}
                    onChange={(event) =>
                      set({
                        options: question.options.map((o, i) =>
                          i === index ? { ...o, text: event.target.value } : o,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="btn btn-quiet"
                    disabled={question.options.length <= 2}
                    onClick={() => set({ options: question.options.filter((_, i) => i !== index) })}
                    aria-label={`Remove option ${LETTERS[index]}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-quiet mt-2 -ml-3"
              disabled={question.options.length >= MAX_OPTIONS}
              onClick={() => set({ options: [...question.options, { text: '', correct: false }] })}
            >
              Add option
            </button>
          </fieldset>
        )}

        {problems.length ? (
          <ul
            role="alert"
            tabIndex={-1}
            data-problem-list
            className="mt-3 grid gap-0.5 font-medium text-wrong"
          >
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
        <div className="mt-4 flex flex-wrap border-t border-line pt-2">
          <button
            type="button"
            className="btn btn-quiet -ml-3 text-base"
            disabled={number === 1}
            onClick={() => onMove(-1)}
            aria-label={`Move question ${number} up`}
            data-move="up"
          >
            Move up
          </button>
          <button
            type="button"
            className="btn btn-quiet text-base"
            disabled={number === total}
            onClick={() => onMove(1)}
            aria-label={`Move question ${number} down`}
            data-move="down"
          >
            Move down
          </button>
          <button
            type="button"
            className="btn btn-quiet text-base"
            disabled={total >= MAX_QUESTIONS}
            onClick={onDuplicate}
            aria-label={`Duplicate question ${number}`}
          >
            Duplicate
          </button>
          <button
            type="button"
            className="btn btn-quiet text-base"
            onClick={onRemove}
            aria-label={`Delete question ${number}`}
          >
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}
