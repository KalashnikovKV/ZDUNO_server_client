import type { EditorQuestion, QuestionType } from '../api/types';

export const MAX_QUESTIONS = 100;
export const MAX_OPTIONS = 10;

/** The kinds of question, as the editor names them. */
export const QUESTION_TYPES = [
  { value: 'single', label: 'One answer' },
  { value: 'multiple', label: 'Several answers' },
  { value: 'text', label: 'Typed answer' },
] as const satisfies readonly { value: QuestionType; label: string }[];

/** A question in the editor, with a stable key for React lists. */
export type DraftQuestion = EditorQuestion & { key: string };

let counter = 0;
export const newKey = () => `q${Date.now().toString(36)}${(counter += 1)}`;

export function withKeys(questions: EditorQuestion[]): DraftQuestion[] {
  return questions.map((question) => ({ ...question, key: newKey() }));
}

export function blankQuestion(type: QuestionType): DraftQuestion {
  return {
    key: newKey(),
    type,
    prompt: '',
    points: 1,
    options:
      type === 'text'
        ? []
        : [
            { text: '', correct: false },
            { text: '', correct: false },
            { text: '', correct: false },
          ],
    answers: type === 'text' ? [''] : [],
  };
}

/** Switching the answer type keeps what still makes sense. */
export function changeType(question: DraftQuestion, type: QuestionType): DraftQuestion {
  if (type === question.type) return question;
  if (type === 'text') {
    const fromKey = question.options.filter((o) => o.correct && o.text.trim()).map((o) => o.text);
    return { ...question, type, options: [], answers: fromKey.length ? fromKey : [''] };
  }
  let options = question.options.length >= 2 ? question.options : blankQuestion(type).options;
  if (question.type === 'text') {
    // Accepted answers become marked options, plus one empty option while there is room.
    options = question.answers
      .filter((a) => a.trim())
      .slice(0, MAX_OPTIONS)
      .map((text) => ({ text, correct: true }));
    if (options.length < MAX_OPTIONS) options.push({ text: '', correct: false });
    if (options.length < 2) options.push({ text: '', correct: false });
  }
  if (type === 'single') {
    // One answer: only the first marked option stays marked.
    let seen = false;
    options = options.map((option) => {
      const keep = option.correct && !seen;
      if (option.correct) seen = true;
      return { ...option, correct: keep };
    });
  }
  return { ...question, type, options, answers: [] };
}

export function toggleCorrect(question: DraftQuestion, index: number): DraftQuestion {
  return {
    ...question,
    options: question.options.map((option, i) => {
      if (question.type === 'single') return { ...option, correct: i === index };
      return i === index ? { ...option, correct: !option.correct } : option;
    }),
  };
}

export function move<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  if (item !== undefined) copy.splice(to, 0, item);
  return copy;
}

/** The same rules the API applies, checked before saving so mistakes show next to the question. */
export function problemsOf(question: EditorQuestion): string[] {
  const problems: string[] = [];
  if (!question.prompt.trim()) problems.push('Write the question.');
  if (!Number.isInteger(question.points) || question.points < 1 || question.points > 100) {
    problems.push('Points must be a whole number from 1 to 100.');
  }
  if (question.type === 'text') {
    const answers = question.answers.map((a) => a.trim()).filter(Boolean);
    if (!answers.length) problems.push('Add at least one accepted answer.');
    if (new Set(answers.map((a) => a.toLowerCase())).size !== answers.length) {
      problems.push('Accepted answers repeat each other.');
    }
    return problems;
  }
  const texts = question.options.map((o) => o.text.trim());
  if (texts.some((t) => !t)) problems.push('Fill in every option or remove the empty ones.');
  if (question.options.length < 2) problems.push('Add at least two options.');
  if (question.options.length > MAX_OPTIONS) problems.push(`Keep at most ${MAX_OPTIONS} options.`);
  if (new Set(texts.filter(Boolean).map((t) => t.toLowerCase())).size !== texts.filter(Boolean).length) {
    problems.push('Two options say the same thing.');
  }
  const marked = question.options.filter((o) => o.correct).length;
  if (question.type === 'single' && marked !== 1) problems.push('Fill the circle of the one correct option.');
  if (question.type === 'multiple' && marked < 1) problems.push('Fill the square of every correct option.');
  return problems;
}

/** Trimmed copy for the API; empty accepted answers are dropped. */
export function cleanQuestions(questions: DraftQuestion[]): EditorQuestion[] {
  return questions.map((question) => ({
    type: question.type,
    prompt: question.prompt.trim(),
    points: question.points,
    options: question.options.map((option) => ({ text: option.text.trim(), correct: option.correct })),
    answers: question.answers.map((answer) => answer.trim()).filter(Boolean),
  }));
}

/** "3.options" from the API → question index 3. */
export function questionIndexOf(path: string): number | null {
  const match = /^(\d+)(\.|$)/.exec(path);
  return match ? Number(match[1]) : null;
}
