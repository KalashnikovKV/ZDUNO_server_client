/* What the API sends and takes. A change of format there is a change here (and in test/). */

export type Role = 'owner' | 'editor';
/** The ink a company prints its sheets in (DESIGN.md, "Company themes"); 'form' is the default yellow. */
export type Theme = 'form' | 'ink' | 'plum' | 'slate' | 'teal';
export type QuizStatus = 'draft' | 'published' | 'closed';
export type QuestionType = 'single' | 'multiple' | 'text';
/**
 * When participants see their marks. With instant marks and unlimited sheets the answers can be
 * learned by starting again, so a quiz with a pass mark normally shows them after it closes.
 */
export type Feedback = 'instant' | 'on_hand_in' | 'after_close';

export interface Company {
  id: string;
  name: string;
  theme: Theme;
  /** Days the answer sheets of a closed quiz are kept before the server deletes them (30–3650). */
  retentionDays: number;
}

/** The range PATCH /api/company accepts for retentionDays (MIN/MAX_RETENTION_DAYS in the API). */
export const RETENTION_DAYS = { min: 30, max: 3650 } as const;

export interface Profile {
  user: { id: string; email: string; name: string; role: Role; mustChangePassword: boolean };
  company: Company;
  participantAppUrl: string;
}

export interface Member {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface QuizSummary {
  id: string;
  title: string;
  status: QuizStatus;
  accessCode: string | null;
  timeLimitSeconds: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  questionCount: number;
  attemptCount: number;
  feedback: Feedback;
}

/** A question as the organizer edits it: options carry the answer key. */
export interface EditorQuestion {
  id?: string;
  type: QuestionType;
  prompt: string;
  points: number;
  options: { text: string; correct: boolean }[];
  answers: string[];
}

export interface QuizDetail {
  id: string;
  title: string;
  description: string;
  status: QuizStatus;
  accessCode: string | null;
  timeLimitSeconds: number;
  /** Share of points needed to pass, or null when the quiz is not pass/fail. */
  passPercent: number | null;
  feedback: Feedback;
  /** What participants type under their name, such as "Employee number"; null: only the name. */
  participantIdLabel: string | null;
  /** The questions are still exactly those of a built-in template, whose answers are public. */
  templateUnchanged: boolean;
  isTemplate: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
  /** When the server closes a live quiz by itself; null for a draft or a closed quiz. */
  closesAt: string | null;
  attemptCount: number;
  maxScore: number;
  questions: EditorQuestion[];
}

export interface TemplateSummary {
  id: string;
  source: 'builtin' | 'company';
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  questionCount: number;
  createdAt: string | null;
}

export interface TemplateDetail {
  id: string;
  source: 'builtin' | 'company';
  title: string;
  description: string;
  timeLimitSeconds: number;
  passPercent: number | null;
  questions: EditorQuestion[];
}

export type EndedBy = 'handed_in' | 'time_up' | 'closed';

/** The longest participantIdLabel PATCH /api/quizzes/:id accepts. */
export const ID_LABEL_MAX = 40;

export interface AttemptResult {
  id: string;
  rank: number;
  participantName: string;
  /** What they typed under their name when the quiz asks for an ID; null otherwise. */
  participantId: string | null;
  /** The ID, or else the name, folded the way the server counts sheets of one person. */
  personKey: string;
  /** 1, 2, 3… among the sheets of the same person, in the order they were started. */
  sheetNumber: number;
  sheetsByThisPerson: number;
  startedAt: string;
  finishedAt: string | null;
  inProgress: boolean;
  /** Why the sheet ended, as the server recorded it; null while answering. */
  endedBy: EndedBy | null;
  durationSeconds: number;
  score: number;
  maxScore: number;
  correctCount: number;
  answeredCount: number;
  /** Decided by the server: null while answering or without a pass mark. */
  passed: boolean | null;
  marks: (boolean | null)[];
}

/** How one question went, over all sheets. */
export interface ResultQuestion {
  id: string;
  position: number;
  type: QuestionType;
  prompt: string;
  answered: number;
  correct: number;
  correctPercent: number | null;
  /** Choice questions: how many sheets marked each option; `correct` is the key. */
  options: { text: string; correct: boolean; chosen: number }[];
  /** Text questions: the most common typed answers, grouped the way they are graded. */
  typed: { text: string; correct: boolean; count: number }[];
  typedNotShown: number;
}

export interface QuizResults {
  quiz: {
    id: string;
    title: string;
    status: QuizStatus;
    accessCode: string | null;
    timeLimitSeconds: number;
    passPercent: number | null;
    maxScore: number;
    feedback: Feedback;
    /** What the ID column is called; null when the quiz asks only for a name. */
    participantIdLabel: string | null;
  };
  summary: {
    participants: number;
    finished: number;
    inProgress: number;
    /** A live quiz that has as many sheets as one may hold: nobody new can join. */
    full: boolean;
    /** Sheets participants deleted themselves; they count nowhere else. */
    erased: number;
    averagePercent: number | null;
    bestScore: number | null;
    /** Handed-in sheets at or above the pass mark; null without one. */
    passed: number | null;
  };
  questions: ResultQuestion[];
  attempts: AttemptResult[];
}

/** One participant's sheet with the key beside every answer (organizers only). */
export interface AttemptSheet {
  quiz: {
    id: string;
    title: string;
    status: QuizStatus;
    feedback: Feedback;
    participantIdLabel: string | null;
  };
  attempt: AttemptResult;
  questions: {
    id: string;
    position: number;
    type: QuestionType;
    prompt: string;
    points: number;
    options: { text: string; correct: boolean; chosen: boolean }[];
    accepted: string[];
    typed: string | null;
    mark: boolean | null;
    pointsAwarded: number;
  }[];
}

/** Things the activity log records (exact strings from the API). */
export type AuditAction =
  | 'team.add'
  | 'team.remove'
  | 'team.role'
  | 'team.reset_password'
  | 'company.update'
  | 'quiz.publish'
  | 'quiz.close'
  | 'quiz.delete'
  | 'template.delete'
  | 'sheet.remove'
  | 'results.csv'
  | 'sessions.sign_out_others';

/** One entry of the activity log (GET /api/audit, owners only). */
export interface AuditEvent {
  id: string;
  at: string;
  /** Who did it. The name is a snapshot: a removed account keeps it, with a null id. */
  actor: { id: string | null; name: string };
  /** An AuditAction; a newer server may send one this panel does not know yet. */
  action: AuditAction | (string & {});
  target: { type: 'user' | 'company' | 'quiz' | 'sheet'; id: string | null; label: string | null } | null;
  /**
   * team.role: {from, to}; company.update: {name|theme|retentionDays: {from, to}};
   * sheet.remove: {quizId, quizTitle}.
   */
  details: Record<string, unknown>;
}

export interface AuditPage {
  events: AuditEvent[];
  /**
   * Pass as `before` for the next, older page, exactly as received: it has microseconds, which a
   * round trip through Date would cut off. Null when there is nothing older.
   */
  next: string | null;
}
