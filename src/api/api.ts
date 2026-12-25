import type { SerializedError } from '@reduxjs/toolkit';
import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  type FetchBaseQueryMeta,
} from '@reduxjs/toolkit/query/react';

export type Role = 'owner' | 'editor';
/** The ink a company prints its sheets in (DESIGN.md, «Темы компаний»); 'form' is the default green. */
export type Theme = 'form' | 'ink' | 'plum' | 'slate' | 'teal';
export type QuizStatus = 'draft' | 'published' | 'closed';
export type QuestionType = 'single' | 'multiple' | 'text';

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
  isTemplate: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  closedAt: string | null;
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

export interface AttemptResult {
  id: string;
  rank: number;
  participantName: string;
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

export interface QuizResults {
  quiz: {
    id: string;
    title: string;
    status: QuizStatus;
    accessCode: string | null;
    timeLimitSeconds: number;
    passPercent: number | null;
    maxScore: number;
  };
  summary: {
    participants: number;
    finished: number;
    inProgress: number;
    averagePercent: number | null;
    bestScore: number | null;
    /** Handed-in sheets at or above the pass mark; null without one. */
    passed: number | null;
  };
  questions: {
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
  }[];
  attempts: AttemptResult[];
}

/** One participant's sheet with the key beside every answer (organizers only). */
export interface AttemptSheet {
  quiz: { id: string; title: string; status: QuizStatus };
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

/** What the API takes for a question: text questions send answers, choice questions send options. */
export function toQuestionInput(question: EditorQuestion) {
  return question.type === 'text'
    ? { type: question.type, prompt: question.prompt, points: question.points, answers: question.answers }
    : { type: question.type, prompt: question.prompt, points: question.points, options: question.options };
}

const rawBaseQuery = fetchBaseQuery({
  // Same origin as the panel: in development Vite proxies /api, in production nginx does.
  baseUrl: new URL('/api/', window.location.origin).toString(),
  credentials: 'same-origin',
});

/**
 * When a session expires or a temporary password must be replaced, any request may answer
 * 401/403. Re-reading the profile lets the route guard send the person to the right page.
 */
const baseQuery: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  object,
  FetchBaseQueryMeta
> = async (args, apiContext, extra) => {
  const result = await rawBaseQuery(args, apiContext, extra);
  const status = result.error?.status;
  const code = (result.error?.data as ApiErrorBody | undefined)?.error?.code;
  // Their 401 is an answer to show in the form (a wrong password), not an ended session. A 401
  // from changePassword is one: the session behind a temporary password ends after 7 days.
  const own = ['me', 'signIn', 'signUp', 'options'].includes(apiContext.endpoint);
  if (!own && (status === 401 || code === 'password_change_required')) {
    apiContext.dispatch(api.util.invalidateTags(['Me']));
  }
  return result;
};

const ifMatch = (version?: string): Record<string, string> => (version ? { 'If-Match': `"${version}"` } : {});

/**
 * What a save or publish of the draft makes stale. RTK Query invalidates on a refused request too;
 * reloading the quiz then would swap the editor for the published quiz (409 quiz_locked) or the
 * "not found" page, taking the editor's message and the unsaved changes with them. So a refusal
 * refreshes only the list: the editor says what happened and reloads the quiz when asked.
 */
const draftSaved = (result: QuizDetail | undefined, _error: unknown, { id }: { id: string }) =>
  result
    ? [
        { type: 'Quiz' as const, id },
        { type: 'Quiz' as const, id: 'LIST' },
      ]
    : [{ type: 'Quiz' as const, id: 'LIST' }];

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Me', 'Quiz', 'Results', 'Template', 'Team', 'Sessions'],
  endpoints: (build) => ({
    // Sign-in
    options: build.query<{ allowSignup: boolean }, void>({ query: () => 'auth/options' }),
    me: build.query<Profile, void>({ query: () => 'auth/me', providesTags: ['Me'] }),
    signUp: build.mutation<Profile, { companyName: string; name: string; email: string; password: string }>({
      query: (body) => ({ url: 'auth/signup', method: 'POST', body }),
      // A new person may use the same tab: forget everything cached for the last one (another
      // company's quizzes and team), then store the new profile.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(api.util.resetApiState());
          await dispatch(api.util.upsertQueryData('me', undefined, data));
        } catch {
          // The form shows the error.
        }
      },
    }),
    signIn: build.mutation<Profile, { email: string; password: string }>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
      // A new person may use the same tab: forget everything cached for the last one (another
      // company's quizzes and team), then store the new profile.
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(api.util.resetApiState());
          await dispatch(api.util.upsertQueryData('me', undefined, data));
        } catch {
          // The form shows the error.
        }
      },
    }),
    signOut: build.mutation<void, void>({
      query: () => ({ url: 'auth/logout', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } finally {
          dispatch(api.util.resetApiState());
        }
      },
    }),
    changePassword: build.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (body) => ({ url: 'auth/password', method: 'POST', body }),
      // The server signs out other devices when the password changes.
      invalidatesTags: ['Me', 'Sessions'],
    }),
    sessions: build.query<{ otherDevices: number }, void>({
      query: () => 'auth/sessions',
      providesTags: ['Sessions'],
    }),
    signOutOthers: build.mutation<{ signedOut: number }, void>({
      query: () => ({ url: 'auth/sessions/others', method: 'DELETE' }),
      invalidatesTags: ['Sessions'],
    }),

    // Company and team
    // Owner only, the server checks it (403 for someone demoted meanwhile). Any field may come alone.
    updateCompany: build.mutation<Company, { name?: string; theme?: Theme; retentionDays?: number }>({
      query: (body) => ({ url: 'company', method: 'PATCH', body }),
      invalidatesTags: ['Me'],
    }),
    team: build.query<Member[], void>({ query: () => 'users', providesTags: ['Team'] }),
    addMember: build.mutation<
      { user: Member; temporaryPassword: string },
      { email: string; name: string; role: Role }
    >({
      query: (body) => ({ url: 'users', method: 'POST', body }),
      invalidatesTags: ['Team'],
    }),
    updateMember: build.mutation<Member, { id: string; role?: Role; name?: string }>({
      query: ({ id, ...body }) => ({ url: `users/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Team'],
    }),
    removeMember: build.mutation<void, string>({
      query: (id) => ({ url: `users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Team'],
    }),
    resetPassword: build.mutation<{ temporaryPassword: string }, string>({
      query: (id) => ({ url: `users/${id}/reset-password`, method: 'POST' }),
      invalidatesTags: ['Team'],
    }),

    // Quizzes
    quizzes: build.query<QuizSummary[], QuizStatus | undefined>({
      query: (status) => (status ? `quizzes?status=${status}` : 'quizzes'),
      providesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    quiz: build.query<QuizDetail, string>({
      query: (id) => `quizzes/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Quiz', id }],
    }),
    createQuiz: build.mutation<
      QuizDetail,
      { title: string; description?: string; timeLimitSeconds?: number }
    >({
      query: (body) => ({ url: 'quizzes', method: 'POST', body }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    createFromTemplate: build.mutation<QuizDetail, { templateId: string; title?: string }>({
      query: (body) => ({ url: 'quizzes/from-template', method: 'POST', body }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    updateQuiz: build.mutation<
      QuizDetail,
      {
        id: string;
        title?: string;
        description?: string;
        timeLimitSeconds?: number;
        passPercent?: number | null;
        /** updatedAt of the version being edited; the server refuses to save over a newer one. */
        baseVersion?: string;
      }
    >({
      query: ({ id, baseVersion, ...body }) => ({
        url: `quizzes/${id}`,
        method: 'PATCH',
        body,
        headers: ifMatch(baseVersion),
      }),
      invalidatesTags: draftSaved,
    }),
    saveQuestions: build.mutation<
      QuizDetail,
      { id: string; questions: EditorQuestion[]; baseVersion?: string }
    >({
      query: ({ id, questions, baseVersion }) => ({
        url: `quizzes/${id}/questions`,
        method: 'PUT',
        body: questions.map(toQuestionInput),
        headers: ifMatch(baseVersion),
      }),
      invalidatesTags: draftSaved,
    }),
    deleteQuiz: build.mutation<void, string>({
      query: (id) => ({ url: `quizzes/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    publishQuiz: build.mutation<QuizDetail, { id: string; baseVersion?: string }>({
      // With the version on screen: the server refuses to publish one saved by someone else since.
      query: ({ id, baseVersion }) => ({
        url: `quizzes/${id}/publish`,
        method: 'POST',
        headers: ifMatch(baseVersion),
      }),
      invalidatesTags: draftSaved,
    }),
    closeQuiz: build.mutation<QuizDetail, string>({
      query: (id) => ({ url: `quizzes/${id}/close`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Quiz', id },
        { type: 'Quiz', id: 'LIST' },
        { type: 'Results', id },
      ],
    }),
    duplicateQuiz: build.mutation<QuizDetail, string>({
      query: (id) => ({ url: `quizzes/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    saveAsTemplate: build.mutation<{ id: string }, string>({
      query: (id) => ({ url: `quizzes/${id}/save-as-template`, method: 'POST' }),
      invalidatesTags: [{ type: 'Template', id: 'LIST' }],
    }),
    removeAttempt: build.mutation<void, { quizId: string; attemptId: string }>({
      query: ({ quizId, attemptId }) => ({
        url: `quizzes/${quizId}/attempts/${attemptId}`,
        method: 'DELETE',
      }),
      // The quiz carries the sheet count shown in the list and in the delete dialog.
      invalidatesTags: (_result, _error, { quizId }) => [
        { type: 'Results', id: quizId },
        { type: 'Quiz', id: quizId },
        { type: 'Quiz', id: 'LIST' },
      ],
    }),
    results: build.query<QuizResults, string>({
      query: (id) => `quizzes/${id}/results`,
      providesTags: (_result, _error, id) => [{ type: 'Results', id }],
    }),
    // A mutation, not a link: the server allows 10 a minute per person, and a refused download
    // must say so in the panel instead of failing in the browser's download list. The text stays
    // in the store only until the caller has saved it and called reset().
    downloadResults: build.mutation<{ csv: string; filename: string }, string>({
      query: (id) => ({
        url: `quizzes/${encodeURIComponent(id)}/results.csv`,
        // Errors come as JSON; the CSV is decoded with its byte order mark, which Excel needs.
        responseHandler: async (response) =>
          response.headers.get('content-type')?.includes('application/json')
            ? response.json()
            : new TextDecoder('utf-8', { ignoreBOM: true }).decode(await response.arrayBuffer()),
      }),
      transformResponse: (csv: string, meta) => ({
        csv,
        filename:
          /filename="([^"]+)"/.exec(meta?.response?.headers.get('content-disposition') ?? '')?.[1] ??
          'zduno-results.csv',
      }),
    }),
    attemptSheet: build.query<AttemptSheet, { quizId: string; attemptId: string }>({
      // Encoded: the id comes from the address bar and must not walk to another path.
      query: ({ quizId, attemptId }) =>
        `quizzes/${encodeURIComponent(quizId)}/attempts/${encodeURIComponent(attemptId)}`,
      // Part of the results: removing a sheet or new answers refresh it with them.
      providesTags: (_result, _error, { quizId }) => [{ type: 'Results', id: quizId }],
    }),

    // Templates
    templates: build.query<TemplateSummary[], void>({
      query: () => 'templates',
      providesTags: [{ type: 'Template', id: 'LIST' }],
    }),
    template: build.query<TemplateDetail, string>({ query: (id) => `templates/${encodeURIComponent(id)}` }),
    deleteTemplate: build.mutation<void, string>({
      query: (id) => ({ url: `templates/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Template', id: 'LIST' }],
    }),
  }),
});

export const {
  useOptionsQuery,
  useMeQuery,
  useSignUpMutation,
  useSignInMutation,
  useSignOutMutation,
  useChangePasswordMutation,
  useSessionsQuery,
  useSignOutOthersMutation,
  useUpdateCompanyMutation,
  useTeamQuery,
  useAddMemberMutation,
  useUpdateMemberMutation,
  useRemoveMemberMutation,
  useResetPasswordMutation,
  useQuizzesQuery,
  useQuizQuery,
  useCreateQuizMutation,
  useCreateFromTemplateMutation,
  useUpdateQuizMutation,
  useSaveQuestionsMutation,
  useDeleteQuizMutation,
  usePublishQuizMutation,
  useCloseQuizMutation,
  useDuplicateQuizMutation,
  useSaveAsTemplateMutation,
  useResultsQuery,
  useDownloadResultsMutation,
  useAttemptSheetQuery,
  useRemoveAttemptMutation,
  useTemplatesQuery,
  useTemplateQuery,
  useDeleteTemplateMutation,
} = api;

type AnyError = FetchBaseQueryError | SerializedError | undefined;

interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: { path: string; message: string }[] };
}

const body = (error: AnyError) =>
  error && 'status' in error ? (error.data as ApiErrorBody | undefined)?.error : undefined;

export const errorStatus = (error: AnyError) =>
  error && 'status' in error && typeof error.status === 'number' ? error.status : undefined;

export const errorCode = (error: AnyError) => body(error)?.code;

/**
 * An owner action refused because the caller is no longer an owner: another owner changed their
 * role after the page opened (the API re-reads the role on every request).
 */
export const notOwnerAnyMore = (error: AnyError) =>
  errorStatus(error) === 403 && errorCode(error) === 'forbidden';

/** Field-level problems from a 400 response: "1.options" → "Mark exactly one correct option". */
export const errorDetails = (error: AnyError) => body(error)?.details ?? [];

export function errorMessage(error: AnyError): string {
  if (!error) return '';
  // The rate limiter's own wording is technical; a locked account keeps the server's message,
  // which says how long the lock lasts.
  if (errorStatus(error) === 429 && errorCode(error) !== 'account_locked') {
    return 'Too many tries. Wait a minute and try again.';
  }
  const message = body(error)?.message;
  if (message) return message;
  if ('status' in error && error.status === 'FETCH_ERROR') {
    return 'No connection to ZDUNO. Check your internet and try again.';
  }
  return 'Something went wrong. Try again.';
}
