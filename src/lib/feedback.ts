import type { Feedback, QuizStatus } from '../api/types';

/** The choices in the editor, each with what participants then see. */
export const FEEDBACK_OPTIONS: readonly { value: Feedback; label: string; hint: string }[] = [
  {
    value: 'instant',
    label: 'After each answer',
    hint: 'Right or wrong shows as soon as they mark an answer. Good for a friendly quiz.',
  },
  {
    value: 'on_hand_in',
    label: 'Score only, when they hand in',
    // Honest about its limit: totals of several sheets can still be compared.
    hint: 'They see their total, not which answers were right, and can change answers until then. Totals of several sheets can still hint at answers; repeat sheets are marked in your results.',
  },
  {
    value: 'after_close',
    label: 'Everything after you close the quiz',
    hint: 'Score and marks appear once you close it, so nobody can work out the answers meanwhile. They can change answers until they hand in.',
  },
];

/**
 * With a pass mark and marks after each answer, a person can start a new sheet and try again
 * until every answer is known: the setting the editor and the publish dialog warn about.
 */
export const answersCanLeak = (feedback: Feedback, passPercent: number | null) =>
  feedback === 'instant' && passPercent !== null;

/**
 * True while participants have to wait for their scores. What the whole room can see, the presenter
 * screen, must then wait too: the server hides the scores from everyone who took the quiz.
 */
export const scoresWait = (feedback: Feedback, status: QuizStatus) =>
  feedback === 'after_close' && status !== 'closed';

/** The line on a published quiz's page saying what participants see and when. */
export function feedbackInWords(feedback: Feedback, status: QuizStatus): string {
  if (feedback === 'instant') return 'People see each mark as soon as they mark an answer.';
  if (feedback === 'on_hand_in') {
    return 'People see their score when they hand in, but not which answers were right.';
  }
  return scoresWait(feedback, status)
    ? 'People see their score and marks once you close the quiz.'
    : 'People can now see their score and marks: the quiz is closed.';
}
