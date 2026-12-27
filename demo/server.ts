import type {
  AuditEvent,
  AuditPage,
  EditorQuestion,
  Member,
  Profile,
  QuizSummary,
  Role,
  TemplateDetail,
  TemplateSummary,
} from '../src/api/types';
import { RETENTION_DAYS } from '../src/api/types';
import { problemsOf } from '../src/lib/editor';
import { newCompany, READY_MADE, withIds, type DemoQuiz, type DemoState } from './company';
import { fillIn, PASSERS_BY, stopSheets } from './people';
import { attemptOf, csvOf, detailOf, resultsOf, sheetCount } from './results';

/*
 * A stand-in for /api/* that lives in the page, for the demo on GitHub Pages only. It answers like
 * ZDUNO_server_admin in formats, codes and words, without its limits. The company is kept in
 * localStorage, because the presenter screen opens in another tab; it starts afresh a day later or
 * when the visitor asks. Nothing leaves the browser.
 */

export const DEMO_KEY = 'zduno.demo.panel.1';
export const PARTICIPANT_DEMO = 'https://kalashnikovkv.github.io/ZDUNO_client';
export const DEMO_EMAIL = 'demo@example.com';
const LASTS_MS = 24 * 60 * 60 * 1000;
const EVENTS_PER_PAGE = 50;
const TITLE_MAX = 120;

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
interface Detail {
  path: string;
  message: string;
}

class Refusal extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Detail[];
  constructor(status: number, code: string, message: string, details?: Detail[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
const notFound = (message: string) => new Refusal(404, 'not_found', message);
const badFields = (details: Detail[]) =>
  new Refusal(400, 'validation_error', 'Some fields are not filled in correctly.', details);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const noContent = () => new Response(null, { status: 204 });

/** Letters and digits nobody mixes up, as in the server's codes. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomCode = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte % ALPHABET.length]).join(
    '',
  );
const temporaryPassword = () => (randomCode(16).toLowerCase().match(/.{4}/g) ?? []).join('-');

/** A field of one line, trimmed; the refusal names the field, so the form can show it there. */
function line(value: unknown, path: string, max: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw badFields([{ path, message: `Use 1 to ${max} characters.` }]);
  return text;
}

interface Call {
  state: DemoState;
  params: Record<string, string>;
  query: URLSearchParams;
  body: Record<string, unknown>;
  /** The draft version the editor started from (If-Match), or null. */
  base: string | null;
  now: number;
}
type Handler = (call: Call) => Response;

/** Dana, the owner the visitor plays. */
const meOf = (state: DemoState): Member => state.members[0]!;

const profileOf = (state: DemoState): Profile => {
  const { id, email, name, role, mustChangePassword } = meOf(state);
  return {
    user: { id, email, name, role, mustChangePassword },
    company: state.company,
    participantAppUrl: PARTICIPANT_DEMO,
  };
};

function log(
  { state, now }: Call,
  action: AuditEvent['action'],
  target: AuditEvent['target'],
  details: AuditEvent['details'] = {},
) {
  const { id, name } = meOf(state);
  // Never the same moment twice: pages of the log are cut by time.
  const last = Date.parse(state.events[0]?.at ?? '') || 0;
  state.events.unshift({
    id: crypto.randomUUID(),
    at: new Date(Math.max(now, last + 1)).toISOString(),
    actor: { id, name },
    action,
    target,
    details,
  });
}

function quizOf({ state, params }: Call, kind: 'quiz' | 'template' = 'quiz'): DemoQuiz {
  const quiz = state.quizzes.find(
    ({ id, isTemplate }) => id === params.id && isTemplate === (kind === 'template'),
  );
  if (!quiz) throw notFound(kind === 'template' ? 'Template not found.' : 'Quiz not found.');
  return quiz;
}

function draftOf(call: Call): DemoQuiz {
  const quiz = quizOf(call);
  if (quiz.status !== 'draft')
    throw new Refusal(409, 'quiz_locked', 'Published quizzes are locked. Duplicate the quiz to change it.');
  if (call.base !== null && call.base !== quiz.updatedAt)
    throw new Refusal(
      412,
      'draft_changed',
      'Someone else saved this draft after you opened it. Load their version, then make your changes again.',
    );
  return quiz;
}

const withoutIds = (questions: EditorQuestion[]) =>
  questions.map(({ type, prompt, points, options, answers }) => ({ type, prompt, points, options, answers }));

const unchanged = ({ templateKey, questions }: DemoQuiz) =>
  JSON.stringify(READY_MADE.find(({ id }) => id === templateKey)?.questions) ===
  JSON.stringify(withoutIds(questions));

const detail = (quiz: DemoQuiz, now: number) => detailOf(quiz, unchanged(quiz), now);

function touch(quiz: DemoQuiz, now: number) {
  quiz.updatedAt = new Date(Math.max(now, Date.parse(quiz.updatedAt) + 1)).toISOString();
}

type Source = Pick<DemoQuiz, 'title' | 'description' | 'timeLimitSeconds' | 'passPercent'> &
  Partial<Pick<DemoQuiz, 'feedback' | 'participantIdLabel' | 'templateKey' | 'isTemplate'>> & {
    questions: EditorQuestion[];
  };

/** A new draft or template of the company, from settings or from another quiz. */
function create({ state, now }: Call, source: Source): DemoQuiz {
  const at = new Date(now).toISOString();
  const quiz: DemoQuiz = {
    id: crypto.randomUUID(),
    title: source.title.slice(0, TITLE_MAX),
    description: source.description,
    status: 'draft',
    accessCode: null,
    timeLimitSeconds: source.timeLimitSeconds,
    passPercent: source.passPercent,
    feedback: source.feedback ?? (source.passPercent === null ? 'instant' : 'after_close'),
    participantIdLabel: source.participantIdLabel ?? null,
    isTemplate: source.isTemplate ?? false,
    templateKey: source.templateKey ?? null,
    createdAt: at,
    updatedAt: at,
    publishedAt: null,
    closedAt: null,
    questions: withIds(withoutIds(source.questions)),
    sheets: [],
  };
  state.quizzes.unshift(quiz);
  return quiz;
}

/** The settings of a quiz found in a request; what was not sent is left out. */
function settingsIn(body: Call['body']): Partial<DemoQuiz> {
  const label = body.participantIdLabel;
  return {
    ...('title' in body && { title: line(body.title, 'title', TITLE_MAX) }),
    ...('description' in body && { description: String(body.description).trim() }),
    ...('timeLimitSeconds' in body && { timeLimitSeconds: Number(body.timeLimitSeconds) }),
    ...('passPercent' in body && { passPercent: body.passPercent as number | null }),
    ...('feedback' in body && { feedback: body.feedback as DemoQuiz['feedback'] }),
    ...('participantIdLabel' in body && {
      participantIdLabel: label === null ? null : line(label, 'participantIdLabel', 40),
    }),
  };
}

function memberOf({ state, params }: Call): Member {
  const member = state.members.find(({ id }) => id === params.id);
  if (!member) throw notFound('This teammate is not in your company.');
  return member;
}
const asTarget = ({ id, name }: Member) => ({ type: 'user' as const, id, label: name });
const aboutQuiz = ({ id, title }: DemoQuiz) => ({ type: 'quiz' as const, id, label: title });

const notInTheDemo = (what: string) => new Refusal(403, 'demo', `${what} is not part of the demo.`);

/** Open without a session, as on the server. */
const PUBLIC = new Set(['GET auth/options', 'POST auth/signup', 'POST auth/login', 'POST auth/logout']);

const ROUTES: Record<string, Handler> = {
  // Sign-in
  'GET auth/options': () => json(200, { allowSignup: false }),
  'POST auth/signup': () => {
    throw new Refusal(403, 'signup_disabled', 'New accounts are created by a company owner.');
  },
  'POST auth/login': ({ state, body }) => {
    if (body.email !== DEMO_EMAIL)
      throw new Refusal(
        401,
        'unauthorized',
        'This demo has no accounts. Use “Open the demo company” at the top of the page.',
      );
    state.signedIn = true;
    return json(200, profileOf(state));
  },
  'POST auth/logout': ({ state }) => {
    state.signedIn = false;
    return noContent();
  },
  'GET auth/me': ({ state }) => json(200, profileOf(state)),
  'POST auth/password': () => {
    throw notInTheDemo('Changing the password');
  },
  'GET auth/sessions': ({ state }) => json(200, { otherDevices: state.otherDevices }),
  'DELETE auth/sessions/others': (call) => {
    const signedOut = call.state.otherDevices;
    call.state.otherDevices = 0;
    log(call, 'sessions.sign_out_others', null);
    return json(200, { signedOut });
  },

  // Company and team
  'PATCH company': (call) => {
    const { state, body } = call;
    const before = { ...state.company };
    if ('name' in body) state.company.name = line(body.name, 'name', 80);
    if ('theme' in body) state.company.theme = body.theme as typeof before.theme;
    if ('retentionDays' in body) {
      const days = Number(body.retentionDays);
      if (!Number.isInteger(days) || days < RETENTION_DAYS.min || days > RETENTION_DAYS.max)
        throw badFields([{ path: 'retentionDays', message: 'Use 30 to 3650 days.' }]);
      state.company.retentionDays = days;
    }
    const changes = (['name', 'theme', 'retentionDays'] as const)
      .filter((field) => before[field] !== state.company[field])
      .map((field) => [field, { from: before[field], to: state.company[field] }]);
    if (changes.length) {
      const { id, name } = state.company;
      log(call, 'company.update', { type: 'company', id, label: name }, Object.fromEntries(changes));
    }
    return json(200, state.company);
  },
  'GET users': ({ state }) => json(200, state.members),
  'POST users': (call) => {
    const { state, body, now } = call;
    const email = line(body.email, 'email', 254).toLowerCase();
    if (state.members.some((member) => member.email === email))
      throw new Refusal(
        409,
        'email_taken',
        'This email cannot be added. Ask your colleague which address they use for work.',
      );
    const user: Member = {
      id: crypto.randomUUID(),
      email,
      name: line(body.name, 'name', 80),
      role: body.role === 'owner' ? 'owner' : 'editor',
      mustChangePassword: true,
      createdAt: new Date(now).toISOString(),
    };
    state.members.push(user);
    log(call, 'team.add', asTarget(user));
    return json(201, { user, temporaryPassword: temporaryPassword() });
  },
  'PATCH users/:id': (call) => {
    const member = memberOf(call);
    const { name, role } = call.body;
    if (role !== undefined && role !== member.role) {
      if (member === meOf(call.state))
        throw new Refusal(400, 'own_role', 'You cannot change your own role. Ask another owner.');
      log(call, 'team.role', asTarget(member), { from: member.role, to: role });
      member.role = role as Role;
    }
    if (name !== undefined) member.name = line(name, 'name', 80);
    return json(200, member);
  },
  'DELETE users/:id': (call) => {
    const member = memberOf(call);
    if (member === meOf(call.state)) throw new Refusal(400, 'own_account', 'You cannot remove yourself.');
    call.state.members = call.state.members.filter((other) => other !== member);
    log(call, 'team.remove', asTarget(member));
    return noContent();
  },
  'POST users/:id/reset-password': (call) => {
    const member = memberOf(call);
    if (member.role === 'owner')
      throw new Refusal(
        403,
        'owner_reset_forbidden',
        'Owners change their own password in Account. Make them an editor first if you must reset it.',
      );
    member.mustChangePassword = true;
    log(call, 'team.reset_password', asTarget(member));
    return json(200, { temporaryPassword: temporaryPassword() });
  },

  // Quizzes
  'GET quizzes': ({ state, query, now }) => {
    const status = query.get('status');
    const list = state.quizzes
      .filter((quiz) => !quiz.isTemplate && (status === null || quiz.status === status))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((quiz): QuizSummary => ({
        id: quiz.id,
        title: quiz.title,
        status: quiz.status,
        accessCode: quiz.accessCode,
        timeLimitSeconds: quiz.timeLimitSeconds,
        createdAt: quiz.createdAt,
        updatedAt: quiz.updatedAt,
        publishedAt: quiz.publishedAt,
        closedAt: quiz.closedAt,
        questionCount: quiz.questions.length,
        attemptCount: sheetCount(quiz, now),
        feedback: quiz.feedback,
      }));
    return json(200, list);
  },
  'POST quizzes': (call) => {
    const settings = {
      title: line(call.body.title, 'title', TITLE_MAX),
      description: '',
      timeLimitSeconds: 300,
      passPercent: null,
      questions: [],
    };
    return json(201, detail(create(call, { ...settings, ...settingsIn(call.body) }), call.now));
  },
  'POST quizzes/from-template': (call) => {
    const { state, body, now } = call;
    const readyMade = READY_MADE.find(({ id }) => id === body.templateId);
    const source: Source | undefined =
      (readyMade && { ...readyMade, templateKey: readyMade.id }) ??
      state.quizzes.find(({ id, isTemplate }) => isTemplate && id === body.templateId);
    if (!source) throw notFound('Template not found.');
    const title = body.title === undefined ? source.title : line(body.title, 'title', TITLE_MAX);
    return json(201, detail(create(call, { ...source, title, isTemplate: false }), now));
  },
  'GET quizzes/:id': (call) => json(200, detail(quizOf(call), call.now)),
  'PATCH quizzes/:id': (call) => {
    const quiz = draftOf(call);
    Object.assign(quiz, settingsIn(call.body));
    touch(quiz, call.now);
    return json(200, detail(quiz, call.now));
  },
  'PUT quizzes/:id/questions': (call) => {
    const quiz = draftOf(call);
    const questions = (call.body as unknown as Partial<EditorQuestion>[]).map((question) => ({
      ...question,
      options: question.options ?? [],
      answers: question.answers ?? [],
    })) as EditorQuestion[];
    const problems = questions.flatMap((question, index) =>
      problemsOf(question).map((message) => ({ path: String(index), message })),
    );
    if (problems.length) throw badFields(problems);
    quiz.questions = withIds(withoutIds(questions));
    touch(quiz, call.now);
    return json(200, detail(quiz, call.now));
  },
  'DELETE quizzes/:id': (call) => {
    const quiz = quizOf(call);
    call.state.quizzes = call.state.quizzes.filter((other) => other !== quiz);
    log(call, 'quiz.delete', aboutQuiz(quiz));
    return noContent();
  },
  'POST quizzes/:id/publish': (call) => {
    const { now } = call;
    const quiz = draftOf(call);
    if (!quiz.questions.length)
      throw new Refusal(400, 'no_questions', 'Add at least one question before publishing.');
    touch(quiz, now);
    quiz.status = 'published';
    quiz.accessCode = randomCode(6);
    quiz.publishedAt = quiz.updatedAt;
    // Nobody can really join, so a few made-up people do: the results come alive in seconds.
    quiz.sheets = fillIn(quiz, PASSERS_BY, { from: now + 4_000, over: 90_000, random: Math.random });
    log(call, 'quiz.publish', aboutQuiz(quiz));
    return json(200, detail(quiz, now));
  },
  'POST quizzes/:id/close': (call) => {
    const { now } = call;
    const quiz = quizOf(call);
    if (quiz.status !== 'published')
      throw new Refusal(409, 'not_live', 'Only a live quiz can be closed. Reload to see its status.');
    quiz.sheets = stopSheets(quiz.sheets, now);
    touch(quiz, now);
    quiz.status = 'closed';
    quiz.closedAt = quiz.updatedAt;
    log(call, 'quiz.close', aboutQuiz(quiz));
    return json(200, detail(quiz, now));
  },
  'POST quizzes/:id/duplicate': (call) => {
    const quiz = quizOf(call);
    const title = quiz.title.startsWith('Copy of ') ? quiz.title : `Copy of ${quiz.title}`;
    return json(201, detail(create(call, { ...quiz, title }), call.now));
  },
  'POST quizzes/:id/save-as-template': (call) =>
    json(201, { id: create(call, { ...quizOf(call), isTemplate: true }).id }),
  'GET quizzes/:id/results': (call) => json(200, resultsOf(quizOf(call), call.now)),
  'GET quizzes/:id/results.csv': (call) => {
    const quiz = quizOf(call);
    log(call, 'results.csv', aboutQuiz(quiz));
    return new Response(csvOf(quiz, call.now), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="zduno-results-${quiz.accessCode ?? 'draft'}.csv"`,
      },
    });
  },
  'GET quizzes/:id/attempts/:attemptId': (call) => {
    const sheet = attemptOf(quizOf(call), call.params.attemptId ?? '', call.now);
    if (!sheet) throw notFound('This answer sheet is not in the quiz.');
    return json(200, sheet);
  },
  'DELETE quizzes/:id/attempts/:attemptId': (call) => {
    const quiz = quizOf(call);
    const sheet = quiz.sheets.find(({ id }) => id === call.params.attemptId);
    if (!sheet) throw notFound('This answer sheet is not in the quiz.');
    quiz.sheets = quiz.sheets.filter((other) => other !== sheet);
    log(
      call,
      'sheet.remove',
      { type: 'sheet', id: sheet.id, label: sheet.name },
      { quizId: quiz.id, quizTitle: quiz.title },
    );
    return noContent();
  },

  // Templates
  'GET templates': ({ state }) => {
    const own = state.quizzes.filter(({ isTemplate }) => isTemplate);
    const list: TemplateSummary[] = [
      ...own.map((template) => ({ ...template, source: 'company' as const })),
      ...READY_MADE.map((template) => ({ ...template, source: 'builtin' as const, createdAt: null })),
    ].map(({ id, source, title, description, timeLimitSeconds, passPercent, questions, createdAt }) => ({
      id,
      source,
      title,
      description,
      timeLimitSeconds,
      passPercent,
      questionCount: questions.length,
      createdAt,
    }));
    return json(200, list);
  },
  'GET templates/:id': (call) => {
    const readyMade = READY_MADE.find(({ id }) => id === call.params.id);
    const { id, title, description, timeLimitSeconds, passPercent, questions } =
      readyMade ?? quizOf(call, 'template');
    const source = readyMade ? 'builtin' : 'company';
    const template: TemplateDetail = {
      id,
      source,
      title,
      description,
      timeLimitSeconds,
      passPercent,
      questions,
    };
    return json(200, template);
  },
  'DELETE templates/:id': (call) => {
    const template = quizOf(call, 'template');
    call.state.quizzes = call.state.quizzes.filter((other) => other !== template);
    log(call, 'template.delete', aboutQuiz(template));
    return noContent();
  },

  // Activity
  'GET audit': ({ state, query }) => {
    const before = query.get('before');
    const older = state.events.filter(({ at }) => before === null || at < before);
    const events = older.slice(0, EVENTS_PER_PAGE);
    const next = older.length > events.length ? (events.at(-1)?.at ?? null) : null;
    return json(200, { events, next } satisfies AuditPage);
  },
};

/** The handler of "GET quizzes/123" with { id: "123" }; a fixed word wins over a parameter. */
function find(method: string, path: string[]) {
  const matches = Object.entries(ROUTES).flatMap(([route, handler]) => {
    const [verb, pattern = ''] = route.split(' ');
    const parts = pattern.split('/');
    if (verb !== method || parts.length !== path.length) return [];
    const params: Record<string, string> = {};
    for (const [index, part] of parts.entries()) {
      const value = path[index] ?? '';
      if (part.startsWith(':')) params[part.slice(1)] = value;
      else if (part !== value) return [];
    }
    return [{ route, handler, params }];
  });
  return matches.sort((a, b) => Object.keys(a.params).length - Object.keys(b.params).length)[0];
}

export function createDemoServer(storage: Storage) {
  // Only for a browser that refuses storage: the company then lives as long as the page.
  let memory: DemoState | null = null;

  function save(state: DemoState) {
    try {
      storage.setItem(DEMO_KEY, JSON.stringify(state));
      memory = null;
    } catch {
      memory = state;
    }
  }
  function startOver(): DemoState {
    const state = newCompany(Date.now());
    save(state);
    return state;
  }
  /** A copy: a refused request must leave nothing of itself behind. */
  function load(now: number): DemoState {
    if (memory) return structuredClone(memory);
    try {
      const state = JSON.parse(storage.getItem(DEMO_KEY) ?? 'null') as DemoState | null;
      if (state && now - state.createdAt < LASTS_MS) return state;
    } catch {
      // Refused or unreadable: a new company.
    }
    return startOver();
  }

  /** Answers a request of the panel the way the API would. */
  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const text = await request.text();
    // From here on nothing waits: another tab cannot slip in between reading and writing.
    const now = Date.now();
    try {
      const path = url.pathname
        .replace(/^\/api\//, '')
        .split('/')
        .map(decodeURIComponent);
      const found = find(request.method, path);
      if (!found) throw notFound('This address does not exist. Check the link.');
      const state = load(now);
      if (!state.signedIn && !PUBLIC.has(found.route))
        throw new Refusal(401, 'unauthorized', 'Sign in to continue.');
      const response = found.handler({
        state,
        params: found.params,
        query: url.searchParams,
        body: text ? (JSON.parse(text) as Record<string, unknown>) : {},
        base: request.headers.get('If-Match')?.replaceAll('"', '') ?? null,
        now,
      });
      save(state);
      return response;
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      const { status, code, message, details } = error;
      return json(status, { error: { code, message, details } });
    }
  }

  return { handle, startOver };
}
