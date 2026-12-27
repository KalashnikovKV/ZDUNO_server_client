import type { AuditEvent, Company, EditorQuestion, Feedback, Member, QuizStatus } from '../src/api/types';
import { fillIn, seededRandom, type DemoSheet } from './people';

/*
 * The made-up company of the demo: its team, quizzes and templates. Written for the demo and used
 * nowhere else: no question of a real quiz or of the API's built-in templates belongs here,
 * because the demo is public and its bundle holds the answers.
 */

export type DemoQuestion = EditorQuestion & { id: string };

export interface DemoQuiz {
  id: string;
  title: string;
  description: string;
  status: QuizStatus;
  accessCode: string | null;
  timeLimitSeconds: number;
  passPercent: number | null;
  feedback: Feedback;
  participantIdLabel: string | null;
  isTemplate: boolean;
  /** The ready-made template it comes from, directly or through copies. */
  templateKey: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  questions: DemoQuestion[];
  sheets: DemoSheet[];
}

export interface DemoState {
  createdAt: number;
  signedIn: boolean;
  otherDevices: number;
  company: Company;
  members: Member[];
  quizzes: DemoQuiz[];
  /** The activity log, newest first. */
  events: AuditEvent[];
}

interface ReadyMade {
  id: `builtin:${string}`;
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  questions: EditorQuestion[];
}

const choice =
  (type: 'single' | 'multiple') =>
  (prompt: string, texts: string[], correct: number[]): EditorQuestion => ({
    type,
    prompt,
    points: 1,
    options: texts.map((text, index) => ({ text, correct: correct.includes(index) })),
    answers: [],
  });
const single = (prompt: string, texts: string[], correct: number) =>
  choice('single')(prompt, texts, [correct]);
const multiple = choice('multiple');
const typed = (prompt: string, answers: string[]): EditorQuestion => ({
  type: 'text',
  prompt,
  points: 1,
  options: [],
  answers,
});

/** The quiz that is live. The same code opens the same quiz in the demo of the participant app. */
export const LIVE_CODE = 'CAFE24';

const FIRST_WEEK = [
  single('Which drink is espresso with hot water added?', ['Americano', 'Flat white', 'Mocha'], 0),
  multiple(
    'Which of these drinks contain milk?',
    ['Cappuccino', 'Espresso', 'Latte', 'Flat white'],
    [0, 2, 3],
  ),
  typed('One word: what do you call the foam on top of a fresh espresso?', ['crema']),
  single(
    'The espresso runs out in ten seconds and tastes sour. What do you change first?',
    ['Grind finer', 'Grind coarser', 'Use a bigger cup'],
    0,
  ),
  single('When do you clean the steam wand?', ['Once a day', 'After every use', 'When it stops working'], 1),
];

const HYGIENE = [
  single('How cold must the milk fridge be?', ['5 °C or colder', 'About 10 °C', 'About 15 °C'], 0),
  multiple(
    'When do you wash your hands?',
    [
      'Before you start work',
      'After handling money',
      'After taking out the bin',
      'Only when they look dirty',
    ],
    [0, 1, 2],
  ),
  single(
    'A guest asks whether the cake has nuts in it, and you are not sure. What do you do?',
    ['Say that it probably does not', 'Check the allergen list', 'Suggest a small piece'],
    1,
  ),
  typed('One word: which allergen is in almond milk?', ['nuts', 'almonds', 'almond']),
];

const AROUND_THE_WORLD = [
  single('Which country grows the most coffee?', ['Colombia', 'Brazil', 'Vietnam'], 1),
  multiple('Which of these are kinds of coffee bean?', ['Arabica', 'Assam', 'Robusta', 'Oolong'], [0, 2]),
  typed('What is the Italian word for milk?', ['latte']),
  single('Where do coffee plants come from?', ['Ethiopia', 'Italy', 'Turkey'], 0),
];

const OPENING = [
  single(
    'What do you switch on first in the morning?',
    ['The music', 'The espresso machine', 'The dishwasher'],
    1,
  ),
  multiple(
    'What do you check before the doors open?',
    ['Milk for the morning', 'Change in the till', 'The weather'],
    [0, 1],
  ),
  typed('At what time do we open? Write it as 8:00.', ['7:30', '07:30']),
];

/** The ready-made templates of the demo, in place of the ones the API comes with. */
export const READY_MADE: readonly ReadyMade[] = [
  {
    id: 'builtin:demo-guests',
    title: 'Looking after guests',
    description: 'Greeting, complaints and difficult moments at the counter.',
    timeLimitSeconds: 300,
    passPercent: 75,
    questions: [
      single(
        'There is a long queue and a new guest comes in. What do you do?',
        ['Nothing, they can see the queue', 'Look up and greet them', 'Ask them to come back later'],
        1,
      ),
      single(
        'A guest says the coffee is cold. What comes first?',
        ['Explain that it was hot', 'Offer to make a new one', 'Call the manager'],
        1,
      ),
      multiple(
        'What do you repeat when you take an order?',
        ['The drinks', 'Changes such as oat milk', 'What the guest is wearing'],
        [0, 1],
      ),
      typed('One word: what do you say when you hand over the change?', ['thanks', 'thank you']),
    ],
  },
  {
    id: 'builtin:demo-numbers',
    title: 'Numbers for a Friday',
    description: 'Five light minutes for the whole team.',
    timeLimitSeconds: 240,
    passPercent: null,
    questions: [
      single('How many minutes are there in a day?', ['1,240', '1,440', '2,400'], 1),
      multiple('Which of these numbers are prime?', ['2', '9', '11', '15'], [0, 2]),
      typed('What is 7 times 8?', ['56']),
      single('How many sides does a hexagon have?', ['Five', 'Six', 'Eight'], 1),
    ],
  },
];

export const withIds = (questions: EditorQuestion[]): DemoQuestion[] =>
  questions.map((question) => ({ ...question, id: crypto.randomUUID() }));

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const TEAM = ['Mia Berger', 'Jonas Weiss', 'Aylin Kaya', 'Tom Becker', 'Priya Nair', 'Luca Romano'];
const MORE = [
  'Eva Novak',
  'Ben Fischer',
  'Sofia Lind',
  'Omar Said',
  'Klara Holm',
  'Marek Dvorak',
  'Ines Costa',
];

/** The company as a visitor finds it. Times are counted back from now, so it never looks old. */
export function newCompany(now: number): DemoState {
  const random = seededRandom(24);
  const iso = (ago: number) => new Date(now - ago).toISOString();
  const me: Member = {
    id: crypto.randomUUID(),
    email: 'demo@example.com',
    name: 'Dana Hill',
    role: 'owner',
    mustChangePassword: false,
    createdAt: iso(90 * DAY),
  };
  const sam: Member = {
    id: crypto.randomUUID(),
    email: 'sam@example.com',
    name: 'Sam Ortiz',
    role: 'editor',
    mustChangePassword: false,
    createdAt: iso(60 * DAY),
  };
  const noor: Member = {
    id: crypto.randomUUID(),
    email: 'noor@example.com',
    name: 'Noor Haddad',
    role: 'editor',
    mustChangePassword: true,
    createdAt: iso(2 * DAY),
  };

  const quiz = (
    settings: Pick<DemoQuiz, 'title' | 'description' | 'timeLimitSeconds'> & Partial<DemoQuiz>,
    questions: EditorQuestion[],
    ago: number,
  ): DemoQuiz => ({
    id: crypto.randomUUID(),
    status: 'draft',
    accessCode: null,
    passPercent: null,
    feedback: 'instant',
    participantIdLabel: null,
    isTemplate: false,
    templateKey: null,
    createdAt: iso(ago + DAY),
    updatedAt: iso(ago),
    publishedAt: null,
    closedAt: null,
    sheets: [],
    ...settings,
    questions: withIds(questions),
  });

  const live = quiz(
    {
      title: 'First week behind the bar',
      description: 'Coffee basics for new baristas.',
      timeLimitSeconds: 300,
      status: 'published',
      accessCode: LIVE_CODE,
      publishedAt: iso(6 * MINUTE),
    },
    FIRST_WEEK,
    6 * MINUTE,
  );
  // Six have been at it already; the others join while the visitor is looking.
  live.sheets = [
    ...fillIn(live, TEAM, { from: now - 5 * MINUTE, over: 3 * MINUTE, random }),
    ...fillIn(live, MORE, { from: now - MINUTE, over: 5 * MINUTE, random }),
  ];

  const hygiene = quiz(
    {
      title: 'Food hygiene check',
      description: 'Everyone who works with food takes it once a year.',
      timeLimitSeconds: 300,
      passPercent: 75,
      feedback: 'after_close',
      participantIdLabel: 'Employee number',
      status: 'closed',
      accessCode: 'FSH7K2',
      publishedAt: iso(6 * DAY),
      closedAt: iso(5 * DAY),
    },
    HYGIENE,
    5 * DAY,
  );
  hygiene.sheets = [
    ...fillIn(hygiene, [...TEAM, ...MORE], { from: now - 6 * DAY, over: 3 * 60 * MINUTE, random }),
    // Two people tried again: the results mark a second sheet of the same person.
    ...fillIn(hygiene, TEAM.slice(2, 4), {
      from: now - 6 * DAY + 4 * 60 * MINUTE,
      over: 60 * MINUTE,
      random,
    }),
  ];

  const friday = quiz(
    {
      title: 'Coffee around the world',
      description: 'A Friday quiz for the whole team.',
      timeLimitSeconds: 240,
      feedback: 'on_hand_in',
      status: 'closed',
      accessCode: 'WRD9M4',
      publishedAt: iso(13 * DAY),
      closedAt: iso(12 * DAY),
    },
    AROUND_THE_WORLD,
    12 * DAY,
  );
  friday.sheets = fillIn(friday, [...TEAM, ...MORE.slice(0, 5)], {
    from: now - 13 * DAY,
    over: 30 * MINUTE,
    random,
  });

  const draft = quiz(
    { title: 'Opening the shop', description: 'For the early shift.', timeLimitSeconds: 180 },
    OPENING,
    DAY,
  );
  const template = quiz(
    {
      title: 'New barista, first day',
      description: 'Our own starting point for every new colleague.',
      timeLimitSeconds: 300,
      isTemplate: true,
    },
    [...FIRST_WEEK.slice(0, 3), ...OPENING.slice(0, 1)],
    30 * DAY,
  );

  const event = (
    ago: number,
    actor: Member,
    action: AuditEvent['action'],
    target: AuditEvent['target'],
    details: AuditEvent['details'] = {},
  ): AuditEvent => ({
    id: crypto.randomUUID(),
    at: iso(ago),
    actor: { id: actor.id, name: actor.name },
    action,
    target,
    details,
  });
  const about = ({ id, title }: DemoQuiz) => ({ type: 'quiz' as const, id, label: title });
  const company: Company = { id: crypto.randomUUID(), name: 'Demo Café', theme: 'teal', retentionDays: 365 };

  return {
    createdAt: now,
    signedIn: true,
    otherDevices: 1,
    company,
    members: [me, sam, noor],
    quizzes: [live, draft, hygiene, friday, template],
    events: [
      event(6 * MINUTE, me, 'quiz.publish', about(live)),
      event(2 * DAY, me, 'team.add', { type: 'user', id: noor.id, label: noor.name }),
      event(5 * DAY - 10 * MINUTE, me, 'results.csv', about(hygiene)),
      event(5 * DAY, sam, 'quiz.close', about(hygiene)),
      event(6 * DAY, sam, 'quiz.publish', about(hygiene)),
      event(12 * DAY, me, 'quiz.close', about(friday)),
      event(13 * DAY, me, 'quiz.publish', about(friday)),
      event(
        20 * DAY,
        me,
        'company.update',
        { type: 'company', id: company.id, label: company.name },
        { theme: { from: 'form', to: 'teal' } },
      ),
    ],
  };
}
