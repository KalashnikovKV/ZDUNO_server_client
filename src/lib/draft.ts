import type { EditorQuestion, Feedback, QuizDetail } from '../api/types';
import { cleanQuestions, withKeys, type DraftQuestion } from './editor';

/** A quiz as it is being edited, before anything reaches the server. */
export interface Draft {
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

/** What the server would store for a draft: compared to tell what changed, and sent on Save. */
export interface Snapshot {
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  feedback: Feedback;
  participantIdLabel: string | null;
  questions: EditorQuestion[];
}

/** What the ID field is called until the organizer names it otherwise. */
const DEFAULT_ID_LABEL = 'Employee number';

export const draftOf = (quiz: QuizDetail): Draft => ({
  title: quiz.title,
  description: quiz.description,
  timeLimitSeconds: quiz.timeLimitSeconds,
  passPercent: quiz.passPercent,
  feedback: quiz.feedback,
  askId: quiz.participantIdLabel !== null,
  idLabel: quiz.participantIdLabel ?? DEFAULT_ID_LABEL,
  questions: withKeys(quiz.questions),
});

/** The draft as text, so two versions compare with ===. */
export const snapshot = (draft: Draft) =>
  JSON.stringify({
    title: draft.title.trim(),
    description: draft.description.trim(),
    timeLimitSeconds: draft.timeLimitSeconds,
    passPercent: draft.passPercent,
    feedback: draft.feedback,
    participantIdLabel: draft.askId ? draft.idLabel.trim() : null,
    questions: cleanQuestions(draft.questions),
  } satisfies Snapshot);

/** Everything but the questions: settings go to the server in one PATCH, the questions separately. */
export function settingsOf(draft: Snapshot): Omit<Snapshot, 'questions'> {
  const settings: Partial<Snapshot> = { ...draft };
  delete settings.questions;
  return settings as Omit<Snapshot, 'questions'>;
}

export const settingsDiffer = (a: Snapshot, b: Snapshot) =>
  JSON.stringify(settingsOf(a)) !== JSON.stringify(settingsOf(b));

export const questionsDiffer = (a: Snapshot, b: Snapshot) =>
  JSON.stringify(a.questions) !== JSON.stringify(b.questions);

/**
 * A first pass mark makes a quiz a test, and instant marks would let people learn the answers
 * by starting again: unless the organizer chose otherwise, marks then wait until the quiz closes.
 */
export function withPassMark(draft: Draft, passPercent: number | null, feedbackChosen: boolean): Draft {
  const becomesTest = draft.passPercent === null && passPercent !== null;
  const switchFeedback = becomesTest && draft.feedback === 'instant' && !feedbackChosen;
  return { ...draft, passPercent, feedback: switchFeedback ? 'after_close' : draft.feedback };
}
