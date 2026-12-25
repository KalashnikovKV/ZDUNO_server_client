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
  const complete = problemsOf(question).length === 0;
  const set = (patch: Partial<DraftQuestion>) => onChange({ ...question, ...patch });

  return (
    <li
      className="grid scroll-mt-24 grid-cols-[2.5rem_1fr] border-t border-form-line sm:grid-cols-[3.5rem_1fr]"
      aria-label={`Question ${number}`}
      data-key={question.key}
      data-problems={problems.length ? true : undefined}
    >
      <div className="flex flex-col items-center gap-2 pt-6">
        <span className="condensed tabular text-lg font-semibold leading-7 text-form">{number}</span>
        <span
          className="timing-mark"
          data-filled={complete || undefined}
          title={complete ? 'Ready' : 'Not finished'}
          aria-hidden="true"
        />
      </div>

      <div className="min-w-0 py-5 pr-4 sm:pr-8">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <ChoiceBubbles
            legend={`Answer type of question ${number}`}
            hideLegend
            value={question.type}
            options={TYPES}
            onChange={(type: QuestionType) => onChange(changeType(question, type))}
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-quiet min-h-9 px-2 text-base"
              disabled={number === 1}
              onClick={() => onMove(-1)}
              aria-label={`Move question ${number} up`}
              data-move="up"
            >
              Up
            </button>
            <button
              type="button"
              className="btn btn-quiet min-h-9 px-2 text-base"
              disabled={number === total}
              onClick={() => onMove(1)}
              aria-label={`Move question ${number} down`}
              data-move="down"
            >
              Down
            </button>
            <button
              type="button"
              className="btn btn-quiet min-h-9 px-2 text-base"
              disabled={total >= MAX_QUESTIONS}
              onClick={onDuplicate}
              aria-label={`Duplicate question ${number}`}
            >
              Duplicate
            </button>
            <button
              type="button"
              className="btn btn-quiet min-h-9 px-2 text-base text-pen!"
              onClick={onRemove}
              aria-label={`Delete question ${number}`}
            >
              Delete
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_6.5rem]">
          <div>
            <label htmlFor={`${uid}-prompt`} className="sr-only">
              Question {number}
            </label>
            <textarea
              id={`${uid}-prompt`}
              data-prompt
              className="input min-h-[4.25rem] resize-y text-lg leading-snug"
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
            <p className="text-sm text-graphite-soft">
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
                    className="btn btn-quiet min-h-9 px-2 text-base font-medium text-graphite-soft"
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
              className="btn btn-quiet mt-2"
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
                    className="bubble cursor-pointer hover:border-graphite pointer-coarse:[--bubble-size:2.75rem]"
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
                    className="input py-2"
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
                    className="btn btn-quiet min-h-9 px-2 text-base font-medium text-graphite-soft"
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
              className="btn btn-quiet mt-2"
              disabled={question.options.length >= MAX_OPTIONS}
              onClick={() => set({ options: [...question.options, { text: '', correct: false }] })}
            >
              Add option
            </button>
          </fieldset>
        )}

        {problems.length ? (
          <ul role="alert" tabIndex={-1} data-problem-list className="mt-3 grid gap-0.5 text-sm text-pen">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  );
}
