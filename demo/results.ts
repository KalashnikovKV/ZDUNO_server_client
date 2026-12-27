import type { AttemptResult, AttemptSheet, QuizDetail, QuizResults, ResultQuestion } from '../src/api/types';
import type { DemoQuestion, DemoQuiz } from './company';
import { sheetAt, type DemoAnswer, type DemoSheet } from './people';

/*
 * What the server works out from the sheets (its modules/quizzes/results.ts): marks, places, the
 * tally of every question, one person's sheet and the CSV. Same fields, same order, same rounding.
 */

export const maxScoreOf = (questions: { points: number }[]) =>
  questions.reduce((sum, { points }) => sum + points, 0);

const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?…]$/, '');

function isCorrect(question: DemoQuestion, { chosen, typed }: DemoAnswer): boolean {
  if (question.type === 'text')
    return question.answers.some((accepted) => plain(accepted) === plain(typed ?? ''));
  return question.options.every((option, index) => option.correct === chosen.includes(index));
}

const answerTo = (sheet: DemoSheet, question: DemoQuestion) =>
  sheet.answers.find((answer) => answer.questionId === question.id);

const seenSheets = (quiz: DemoQuiz, now: number) => quiz.sheets.flatMap((sheet) => sheetAt(sheet, now) ?? []);

export const sheetCount = (quiz: DemoQuiz, now: number) => seenSheets(quiz, now).length;

const personKey = ({ personId, name }: DemoSheet) => (personId ?? name).trim().toLowerCase();

/** Every sheet as a row of the table: best score first, then the quicker one. */
function rowsOf(quiz: DemoQuiz, sheets: DemoSheet[], now: number): AttemptResult[] {
  const maxScore = maxScoreOf(quiz.questions);
  const byStart = [...sheets].sort((a, b) => a.startedAt - b.startedAt);
  const rows = sheets.map((sheet): AttemptResult => {
    const marks = quiz.questions.map((question) => {
      const answer = answerTo(sheet, question);
      return answer ? isCorrect(question, answer) : null;
    });
    const score = maxScoreOf(quiz.questions.filter((_question, index) => marks[index]));
    const own = byStart.filter((other) => personKey(other) === personKey(sheet));
    const inProgress = sheet.finishedAt === null;
    return {
      id: sheet.id,
      rank: 0,
      participantName: sheet.name,
      participantId: sheet.personId,
      personKey: personKey(sheet),
      sheetNumber: own.indexOf(sheet) + 1,
      sheetsByThisPerson: own.length,
      startedAt: new Date(sheet.startedAt).toISOString(),
      finishedAt: sheet.finishedAt === null ? null : new Date(sheet.finishedAt).toISOString(),
      inProgress,
      endedBy: sheet.endedBy,
      durationSeconds: Math.round(((sheet.finishedAt ?? now) - sheet.startedAt) / 1000),
      score,
      maxScore,
      correctCount: marks.filter((mark) => mark === true).length,
      answeredCount: marks.filter((mark) => mark !== null).length,
      passed: inProgress || quiz.passPercent === null ? null : score * 100 >= quiz.passPercent * maxScore,
      marks,
    };
  });
  rows.sort(
    (a, b) =>
      b.score - a.score || a.durationSeconds - b.durationSeconds || a.startedAt.localeCompare(b.startedAt),
  );
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    const tie = previous?.score === row.score && previous.durationSeconds === row.durationSeconds;
    row.rank = tie ? previous.rank : index + 1;
  });
  return rows;
}

function tally(question: DemoQuestion, position: number, sheets: DemoSheet[]): ResultQuestion {
  const answers = sheets.flatMap((sheet) => answerTo(sheet, question) ?? []);
  const correct = answers.filter((answer) => isCorrect(question, answer)).length;
  const typed = new Map<string, { text: string; correct: boolean; count: number }>();
  for (const answer of answers) {
    if (answer.typed === null) continue;
    const group = typed.get(plain(answer.typed));
    if (group) group.count += 1;
    else
      typed.set(plain(answer.typed), {
        text: answer.typed,
        correct: isCorrect(question, answer),
        count: 1,
      });
  }
  return {
    id: question.id,
    position: position + 1,
    type: question.type,
    prompt: question.prompt,
    answered: answers.length,
    correct,
    correctPercent: answers.length ? Math.round((correct / answers.length) * 100) : null,
    options: question.options.map((option, index) => ({
      ...option,
      chosen: answers.filter(({ chosen }) => chosen.includes(index)).length,
    })),
    typed: [...typed.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text)),
    typedNotShown: 0,
  };
}

export function resultsOf(quiz: DemoQuiz, now: number): QuizResults {
  const sheets = seenSheets(quiz, now);
  const attempts = rowsOf(quiz, sheets, now);
  const finished = attempts.filter((row) => !row.inProgress);
  const percents = finished.map((row) => (row.maxScore ? (row.score / row.maxScore) * 100 : 0));
  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      status: quiz.status,
      accessCode: quiz.accessCode,
      timeLimitSeconds: quiz.timeLimitSeconds,
      passPercent: quiz.passPercent,
      maxScore: maxScoreOf(quiz.questions),
      feedback: quiz.feedback,
      participantIdLabel: quiz.participantIdLabel,
    },
    summary: {
      participants: attempts.length,
      finished: finished.length,
      inProgress: attempts.length - finished.length,
      full: false,
      erased: 0,
      averagePercent: percents.length
        ? Math.round(percents.reduce((sum, percent) => sum + percent, 0) / percents.length)
        : null,
      bestScore: attempts.length ? Math.max(...attempts.map((row) => row.score)) : null,
      passed: quiz.passPercent === null ? null : finished.filter((row) => row.passed).length,
    },
    questions: quiz.questions.map((question, index) => tally(question, index, sheets)),
    attempts,
  };
}

/** One person's sheet beside the key, or null when the quiz has no such sheet. */
export function attemptOf(quiz: DemoQuiz, attemptId: string, now: number): AttemptSheet | null {
  const sheets = seenSheets(quiz, now);
  const sheet = sheets.find(({ id }) => id === attemptId);
  const attempt = rowsOf(quiz, sheets, now).find(({ id }) => id === attemptId);
  if (!sheet || !attempt) return null;
  const { id, title, status, feedback, participantIdLabel } = quiz;
  return {
    quiz: { id, title, status, feedback, participantIdLabel },
    attempt,
    questions: quiz.questions.map((question, index) => {
      const answer = answerTo(sheet, question);
      const mark = attempt.marks[index] ?? null;
      return {
        id: question.id,
        position: index + 1,
        type: question.type,
        prompt: question.prompt,
        points: question.points,
        options: question.options.map((option, place) => ({
          ...option,
          chosen: answer?.chosen.includes(place) ?? false,
        })),
        accepted: question.answers,
        typed: answer?.typed ?? null,
        mark,
        pointsAwarded: mark ? question.points : 0,
      };
    }),
  };
}

const ENDED = { handed_in: 'handed in', time_up: 'time is up', closed: 'quiz closed' } as const;

/** Text a spreadsheet would run as a formula gets an apostrophe, as on the server. */
function csvCell(value: string | number): string {
  const text = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvOf(quiz: DemoQuiz, now: number): string {
  const { attempts } = resultsOf(quiz, now);
  const label = quiz.participantIdLabel;
  const pass = quiz.passPercent;
  const header = [
    'Rank',
    'Participant',
    ...(label === null ? [] : [label]),
    'Sheet no.',
    'Started (UTC)',
    'Finished (UTC)',
    'Ended',
    'Duration, s',
    'Score',
    'Max score',
    'Percent',
    ...(pass === null ? [] : [`Passed (${pass}%)`]),
    ...quiz.questions.flatMap((_question, index) => [`Q${index + 1}`, `Q${index + 1} answer`]),
  ];
  const lines = attempts.map((row) => {
    const sheet = quiz.sheets.find(({ id }) => id === row.id);
    return [
      row.rank,
      row.participantName,
      ...(label === null ? [] : [row.participantId ?? '']),
      row.sheetNumber,
      row.startedAt,
      row.finishedAt ?? 'in progress',
      row.endedBy ? ENDED[row.endedBy] : '',
      row.durationSeconds,
      row.score,
      row.maxScore,
      row.maxScore ? Math.floor((row.score * 100) / row.maxScore) : 0,
      ...(pass === null ? [] : [row.passed === null ? '' : row.passed ? 'yes' : 'no']),
      ...quiz.questions.flatMap((question, index) => {
        const mark = row.marks[index] ?? null;
        const answer = mark === null || !sheet ? undefined : answerTo(sheet, question);
        const words =
          answer?.typed ?? answer?.chosen.map((place) => question.options[place]?.text ?? '').join('; ');
        return [mark === null ? '' : mark ? 'correct' : 'wrong', words ?? ''];
      }),
    ];
  });
  // The byte order mark lets Excel read names in any alphabet.
  return `\uFEFF${[header, ...lines].map((line) => line.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const AUTO_CLOSE_MS = 365 * 24 * 60 * 60 * 1000;

export const detailOf = (quiz: DemoQuiz, templateUnchanged: boolean, now: number): QuizDetail => ({
  id: quiz.id,
  title: quiz.title,
  description: quiz.description,
  status: quiz.status,
  accessCode: quiz.accessCode,
  timeLimitSeconds: quiz.timeLimitSeconds,
  passPercent: quiz.passPercent,
  feedback: quiz.feedback,
  participantIdLabel: quiz.participantIdLabel,
  templateUnchanged,
  isTemplate: quiz.isTemplate,
  createdAt: quiz.createdAt,
  updatedAt: quiz.updatedAt,
  publishedAt: quiz.publishedAt,
  closedAt: quiz.closedAt,
  closesAt:
    quiz.status === 'published' && quiz.publishedAt
      ? new Date(Date.parse(quiz.publishedAt) + AUTO_CLOSE_MS).toISOString()
      : null,
  attemptCount: sheetCount(quiz, now),
  maxScore: maxScoreOf(quiz.questions),
  questions: quiz.questions,
});
