import { describe, expect, it } from 'vitest';
import {
  blankQuestion,
  changeType,
  cleanQuestions,
  MAX_OPTIONS,
  move,
  problemsOf,
  questionIndexOf,
  toggleCorrect,
  type DraftQuestion,
} from '../src/lib/editor';
import { clockTime, dayInWords, eventInWords } from '../src/lib/activity';
import { answersCanLeak, feedbackInWords } from '../src/lib/feedback';
import { bareUrl, daysInWords, duration, ordinal, repeatSheet, when } from '../src/lib/format';
import { safeNext } from '../src/lib/navigation';
import { problemOf } from '../src/lib/formCheck';
import { handedIn } from '../src/lib/ranking';
import { matchesSearch } from '../src/lib/search';
import type { AttemptResult, AuditEvent } from '../src/api/types';
import { auditEvent } from './api-mock';

const choice = (type: 'single' | 'multiple', marks: boolean[]): DraftQuestion => ({
  ...blankQuestion(type),
  prompt: 'Q?',
  options: marks.map((correct, i) => ({ text: `Option ${i}`, correct })),
});

describe('editor rules', () => {
  it('keeps one marked option when switching to one answer', () => {
    const next = changeType(choice('multiple', [false, true, true]), 'single');
    expect(next.options.map((o) => o.correct)).toEqual([false, true, false]);
  });

  it('turns marked options into accepted answers and back', () => {
    const text = changeType(choice('single', [false, true]), 'text');
    expect(text).toMatchObject({ type: 'text', options: [], answers: ['Option 1'] });
    const back = changeType({ ...text, answers: ['Au', 'Gold'] }, 'multiple');
    expect(back.options).toEqual([
      { text: 'Au', correct: true },
      { text: 'Gold', correct: true },
      { text: '', correct: false },
    ]);
  });

  it('fills one circle or many squares', () => {
    expect(toggleCorrect(choice('single', [true, false]), 1).options.map((o) => o.correct)).toEqual([
      false,
      true,
    ]);
    expect(toggleCorrect(choice('multiple', [true, false]), 1).options.map((o) => o.correct)).toEqual([
      true,
      true,
    ]);
  });

  it('explains what is missing', () => {
    expect(problemsOf(blankQuestion('single'))).toEqual([
      'Write the question.',
      'Fill in every option or remove the empty ones.',
      'Fill the circle of the one correct option.',
    ]);
    expect(problemsOf(choice('single', [true, false]))).toEqual([]);
    expect(problemsOf({ ...blankQuestion('text'), prompt: 'Q', answers: ['au', 'AU'] })).toEqual([
      'Accepted answers repeat each other.',
    ]);
    expect(problemsOf({ ...choice('multiple', [true, false]), points: 0 })).toEqual([
      'Points must be a whole number from 1 to 100.',
    ]);
  });

  it('trims what goes to the server', () => {
    const [clean] = cleanQuestions([{ ...blankQuestion('text'), prompt: '  Q  ', answers: [' Au ', ' '] }]);
    expect(clean).toEqual({ type: 'text', prompt: 'Q', points: 1, options: [], answers: ['Au'] });
  });

  it('moves and maps server paths', () => {
    expect(move(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
    expect(questionIndexOf('3.options')).toBe(3);
    expect(questionIndexOf('title')).toBeNull();
  });
});

describe('switching a typed answer to options', () => {
  it('never makes more options than a question may have', () => {
    const typed: DraftQuestion = {
      ...blankQuestion('text'),
      prompt: 'Name a fire exit sign colour.',
      answers: Array.from({ length: 10 }, (_, i) => `answer ${i + 1}`),
    };
    const single = changeType(typed, 'multiple');
    expect(single.options).toHaveLength(MAX_OPTIONS);
    expect(single.options.every((o) => o.correct && o.text)).toBe(true);
    expect(problemsOf(single)).toEqual([]);

    const few = changeType({ ...blankQuestion('text'), answers: ['Au'] }, 'single');
    expect(few.options).toEqual([
      { text: 'Au', correct: true },
      { text: '', correct: false },
    ]);
    const none = changeType({ ...blankQuestion('text'), answers: [''] }, 'single');
    expect(none.options).toHaveLength(2);

    const tooMany = { ...single, options: [...single.options, { text: 'eleven', correct: false }] };
    expect(problemsOf(tooMany)).toContain(`Keep at most ${MAX_OPTIONS} options.`);
  });
});

describe('formatting and navigation', () => {
  it('formats durations, dates and links', () => {
    expect(duration(300)).toBe('5 min');
    expect(duration(90)).toBe('1 min 30 s');
    const now = new Date(2026, 11, 24, 18, 0);
    expect(when(new Date(2026, 11, 24, 9, 5).toISOString(), now)).toBe('Today, 09:05');
    expect(when(new Date(2026, 11, 23, 9, 5).toISOString(), now)).toBe('Yesterday, 09:05');
    expect(when(new Date(2026, 10, 3).toISOString(), now)).toBe('3 Nov 2026');
    expect(bareUrl('https://quiz.example.com/q/AB3X9K')).toBe('quiz.example.com/q/AB3X9K');
  });

  it('puts a retention period in years or months', () => {
    expect(daysInWords(365)).toBe('1 year');
    expect(daysInWords(3650)).toBe('10 years');
    expect(daysInWords(30)).toBe('about 1 month');
    expect(daysInWords(90)).toBe('about 3 months');
    expect(daysInWords(400)).toBe('about 13 months');
    expect(daysInWords(1000)).toBe('about 2.5 years');
  });

  it('follows only internal paths after sign-in', () => {
    expect(safeNext('/quizzes/1')).toBe('/quizzes/1');
    expect(safeNext('//evil.test')).toBe('/quizzes');
    expect(safeNext('https://evil.test')).toBe('/quizzes');
    expect(safeNext('/\\evil.test')).toBe('/quizzes');
    expect(safeNext(null)).toBe('/quizzes');
    // ?next=/%09/evil.test and friends arrive decoded; browsers drop the tab or line break and
    // would read what is left as //evil.test.
    expect(safeNext(decodeURIComponent('/%09/evil.test'))).toBe('/quizzes');
    expect(safeNext(decodeURIComponent('/%0A/evil.test'))).toBe('/quizzes');
    expect(safeNext(decodeURIComponent('/%0D/evil.test'))).toBe('/quizzes');
    expect(safeNext('/quizzes\\..\\..\\evil')).toBe('/quizzes');
    expect(safeNext('/quizzes?status=draft#top')).toBe('/quizzes?status=draft#top');
  });
});

describe('form checks in the app’s own words', () => {
  interface Attrs {
    type?: string;
    value?: string;
    required?: boolean;
    minLength?: number;
    disabled?: boolean;
    min?: string;
    max?: string;
    step?: string;
  }
  const input = (attrs: Attrs): HTMLInputElement => Object.assign(document.createElement('input'), attrs);

  it('names a missing value, a malformed email and a short password', () => {
    expect(problemOf(input({ required: true, value: '   ' }))).toBe('Fill this in.');
    expect(problemOf(input({ type: 'email', value: 'olga@acme' }))).toBe(
      'Enter an email like name@company.com.',
    );
    expect(problemOf(input({ type: 'email', value: 'olga@acme.test' }))).toBeNull();
    expect(problemOf(input({ minLength: 10, value: 'short' }))).toBe('Use at least 10 characters.');
    expect(problemOf(input({ minLength: 10, value: '' }))).toBeNull();
    expect(problemOf(input({ required: true, disabled: true, value: '' }))).toBeNull();
  });

  it('names a number out of range or not whole, with the range written on the field', () => {
    const days = (value: string) => input({ type: 'number', min: '30', max: '3650', required: true, value });
    expect(problemOf(days('29'))).toBe('Enter a whole number from 30 to 3650.');
    expect(problemOf(days('3651'))).toBe('Enter a whole number from 30 to 3650.');
    expect(problemOf(days('45.5'))).toBe('Enter a whole number from 30 to 3650.');
    expect(problemOf(days('30'))).toBeNull();
    expect(problemOf(days(''))).toBe('Fill this in.');
    expect(problemOf(input({ type: 'number', min: '1', value: '0' }))).toBe(
      'Enter a whole number of at least 1.',
    );
    expect(problemOf(input({ type: 'number', step: 'any', max: '1', value: '1.5' }))).toBe(
      'Enter a number of at most 1.',
    );
  });
});

describe('places on the presenter screen', () => {
  const row = (id: string, score: number, durationSeconds: number, inProgress = false): AttemptResult => ({
    id,
    rank: 0,
    participantName: id,
    participantId: null,
    personKey: id,
    sheetNumber: 1,
    sheetsByThisPerson: 1,
    startedAt: '',
    finishedAt: inProgress ? null : '',
    inProgress,
    endedBy: inProgress ? null : 'handed_in',
    durationSeconds,
    score,
    maxScore: 5,
    correctCount: score,
    answeredCount: 5,
    passed: null,
    marks: [],
  });

  it('places handed-in sheets among themselves and keeps ties together', () => {
    const rows = [row('still answering', 5, 20, true), row('a', 4, 40), row('b', 4, 40), row('c', 4, 55)];
    expect(handedIn(rows).map((r) => [r.participantName, r.rank])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 3],
    ]);
    expect(rows[1]?.rank).toBe(0);
  });
});

describe('finding a quiz', () => {
  const drill = { title: 'Fire safety drill', accessCode: 'AB3X9K' };
  const draft = { title: 'GDPR basics', accessCode: null };

  it('matches words of the title in any case, and everything when empty', () => {
    expect(matchesSearch(drill, '  SAFETY ')).toBe(true);
    expect(matchesSearch(drill, 'gdpr')).toBe(false);
    expect(matchesSearch(draft, '')).toBe(true);
  });

  it('matches the code typed with or without the dash, from three characters', () => {
    expect(matchesSearch(drill, 'ab3-x9k')).toBe(true);
    expect(matchesSearch(drill, 'X9K')).toBe(true);
    // Two letters would match half the codes by chance.
    expect(matchesSearch(drill, '9k')).toBe(false);
    expect(matchesSearch(draft, 'AB3X9K')).toBe(false);
  });
});

describe('repeat sheets', () => {
  it('counts in English ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
    ]);
  });

  it('marks only a second or later sheet of the same person', () => {
    expect(repeatSheet({ sheetNumber: 1, sheetsByThisPerson: 3 })).toBeNull();
    expect(repeatSheet({ sheetNumber: 2, sheetsByThisPerson: 3 })).toBe('2nd sheet of 3');
  });
});

describe('when people see their marks', () => {
  it('warns only about instant marks on a quiz with a pass mark', () => {
    expect(answersCanLeak('instant', 80)).toBe(true);
    expect(answersCanLeak('instant', null)).toBe(false);
    expect(answersCanLeak('on_hand_in', 80)).toBe(false);
    expect(answersCanLeak('after_close', 80)).toBe(false);
  });

  it('says on a closed quiz that the marks are out', () => {
    expect(feedbackInWords('after_close', 'published')).toBe(
      'People see their score and marks once you close the quiz.',
    );
    expect(feedbackInWords('after_close', 'closed')).toBe(
      'People can now see their score and marks: the quiz is closed.',
    );
  });
});

describe('the activity log in words', () => {
  const ED = { type: 'user' as const, id: 'u2', label: 'Ed' };
  const QUIZ = { type: 'quiz' as const, id: 'q1', label: 'Fire safety drill' };
  const say = (event: Partial<AuditEvent>, meId = 'u9') => {
    const { actor, what, changes } = eventInWords(auditEvent(event), meId);
    return [`${actor} ${what}`, ...changes].join(' | ');
  };

  it('has a sentence for every action the API records', () => {
    expect(say({ action: 'team.add', target: ED })).toBe('Olga added Ed to the team.');
    expect(say({ action: 'team.remove', target: ED })).toBe('Olga removed Ed from the team.');
    expect(say({ action: 'team.role', target: ED, details: { from: 'owner', to: 'editor' } })).toBe(
      'Olga changed Ed’s role from owner to editor.',
    );
    expect(say({ action: 'team.reset_password', target: ED })).toBe('Olga reset Ed’s password.');
    expect(
      say({ action: 'company.update', target: null, details: { retentionDays: { from: 365, to: 30 } } }),
    ).toBe('Olga changed how long answer sheets are kept from 365 days to 30 days.');
    expect(
      say({ action: 'company.update', target: null, details: { theme: { from: 'teal', to: 'plum' } } }),
    ).toBe('Olga changed the company colour from Mint to Lilac.');
    expect(say({ action: 'quiz.publish', target: QUIZ })).toBe('Olga published “Fire safety drill”.');
    expect(say({ action: 'quiz.close', target: QUIZ })).toBe('Olga closed “Fire safety drill”.');
    expect(say({ action: 'template.delete', target: QUIZ })).toBe(
      'Olga deleted the template “Fire safety drill”.',
    );
    expect(say({ action: 'quiz.delete', target: QUIZ })).toBe(
      'Olga deleted “Fire safety drill” with its results.',
    );
    expect(
      say({
        action: 'sheet.remove',
        target: { type: 'sheet', id: 'a1', label: 'Bea' },
        details: { quizId: 'q1', quizTitle: 'Fire safety drill' },
      }),
    ).toBe('Olga removed Bea’s answer sheet from “Fire safety drill”.');
    expect(say({ action: 'results.csv', target: QUIZ })).toBe(
      'Olga downloaded the results of “Fire safety drill” as CSV.',
    );
    expect(say({ action: 'sessions.sign_out_others', target: null })).toBe(
      'Olga signed out their other devices.',
    );
  });

  it('speaks to the reader about their own actions and themselves', () => {
    expect(say({ action: 'sessions.sign_out_others', target: null }, 'u1')).toBe(
      'You signed out your other devices.',
    );
    expect(
      say(
        {
          actor: { id: 'u3', name: 'Max' },
          action: 'team.role',
          target: { ...ED, id: 'u1' },
          details: { from: 'owner', to: 'editor' },
        },
        'u1',
      ),
    ).toBe('Max changed your role from owner to editor.');
  });

  it('copes with a removed account, a missing target or detail and an action it does not know', () => {
    expect(say({ actor: { id: null, name: 'Ed' }, action: 'quiz.publish', target: null })).toBe(
      'Ed published a quiz.',
    );
    expect(say({ action: 'sheet.remove', target: { type: 'sheet', id: 'a1', label: 'Bea' } })).toBe(
      'Olga removed Bea’s answer sheet from the results.',
    );
    expect(say({ action: 'team.role', target: ED, details: {} })).toBe('Olga changed Ed’s role.');
    expect(say({ action: 'quiz.archive' })).toBe(
      'Olga did something this panel cannot describe yet (quiz.archive).',
    );
    expect(
      say({
        action: 'company.update',
        target: null,
        details: { name: { from: 'A', to: 'B' }, theme: { from: 'form', to: 'mint' } },
      }),
    ).toBe(
      'Olga changed the company settings. | Name: from “A” to “B”. | Company colour: from Yellow to mint.',
    );
  });

  it('heads each day in words and tells the time on this device’s clock', () => {
    const now = new Date(2026, 11, 25, 9, 30);
    expect(dayInWords(new Date(2026, 11, 25, 0, 5).toISOString(), now)).toBe('Today');
    expect(dayInWords(new Date(2026, 11, 24, 23, 55).toISOString(), now)).toBe('Yesterday');
    expect(dayInWords(new Date(2026, 11, 21, 12, 0).toISOString(), now)).toMatch(
      /^Monday,? 21 December 2026$/,
    );
    expect(clockTime(new Date(2026, 11, 25, 14, 5).toISOString())).toBe('14:05');
  });
});
