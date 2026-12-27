import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  type FetchBaseQueryMeta,
  type TypedMutationOnQueryStarted,
} from '@reduxjs/toolkit/query/react';
import { errorCode } from './errors';
import type {
  AttemptSheet,
  AuditPage,
  Company,
  EditorQuestion,
  Feedback,
  Member,
  Profile,
  QuizDetail,
  QuizResults,
  QuizStatus,
  QuizSummary,
  Role,
  TemplateDetail,
  TemplateSummary,
  Theme,
} from './types';

/** What the API takes for a question: text questions send answers, choice questions send options. */
function toQuestionInput(question: EditorQuestion) {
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
  // Their 401 is an answer to show in the form (a wrong password), not an ended session. A 401
  // from changePassword is one: the session behind a temporary password ends after 7 days.
  const own = ['me', 'signIn', 'signUp', 'options'].includes(apiContext.endpoint);
  if (!own && (result.error?.status === 401 || errorCode(result.error) === 'password_change_required')) {
    apiContext.dispatch(api.util.invalidateTags(['Me']));
  }
  return result;
};

/**
 * A path under /api. Every value is encoded: an id can come from the address bar and must not walk
 * to another path.
 */
const path = (parts: TemplateStringsArray, ...values: string[]) =>
  parts.reduce((url, part, index) => `${url}${encodeURIComponent(values[index - 1] ?? '')}${part}`);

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

/**
 * After signing in or up. A new person may use the same tab: forget everything cached for the last
 * one (another company's quizzes and team), then store the new profile.
 */
const startAsNewPerson: TypedMutationOnQueryStarted<Profile, unknown, typeof baseQuery, 'api'> = async (
  _arg,
  { dispatch, queryFulfilled },
) => {
  try {
    const { data } = await queryFulfilled;
    dispatch(api.util.resetApiState());
    await dispatch(api.util.upsertQueryData('me', undefined, data));
  } catch {
    // The form shows the error.
  }
};

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Me', 'Quiz', 'Results', 'Template', 'Team', 'Sessions', 'Audit'],
  endpoints: (build) => ({
    // Sign-in
    options: build.query<{ allowSignup: boolean }, void>({ query: () => 'auth/options' }),
    me: build.query<Profile, void>({ query: () => 'auth/me', providesTags: ['Me'] }),
    signUp: build.mutation<Profile, { companyName: string; name: string; email: string; password: string }>({
      query: (body) => ({ url: 'auth/signup', method: 'POST', body }),
      onQueryStarted: startAsNewPerson,
    }),
    signIn: build.mutation<Profile, { email: string; password: string }>({
      query: (body) => ({ url: 'auth/login', method: 'POST', body }),
      onQueryStarted: startAsNewPerson,
    }),
    signOut: build.mutation<void, void>({
      query: () => ({ url: 'auth/logout', method: 'POST' }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          dispatch(api.util.resetApiState());
        } catch {
          // Still signed in: the session lives on the server. The menu says so.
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
      query: ({ id, ...body }) => ({ url: path`users/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['Team'],
    }),
    removeMember: build.mutation<void, string>({
      query: (id) => ({ url: path`users/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Team'],
    }),
    resetPassword: build.mutation<{ temporaryPassword: string }, string>({
      query: (id) => ({ url: path`users/${id}/reset-password`, method: 'POST' }),
      invalidatesTags: ['Team'],
    }),

    // Quizzes
    quizzes: build.query<QuizSummary[], QuizStatus | undefined>({
      query: (status) => (status ? `quizzes?status=${status}` : 'quizzes'),
      providesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    quiz: build.query<QuizDetail, string>({
      query: (id) => path`quizzes/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Quiz', id }],
    }),
    createQuiz: build.mutation<
      QuizDetail,
      {
        title: string;
        description?: string;
        timeLimitSeconds?: number;
        feedback?: Feedback;
        participantIdLabel?: string | null;
      }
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
        feedback?: Feedback;
        participantIdLabel?: string | null;
        /** updatedAt of the version being edited; the server refuses to save over a newer one. */
        baseVersion?: string;
      }
    >({
      query: ({ id, baseVersion, ...body }) => ({
        url: path`quizzes/${id}`,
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
        url: path`quizzes/${id}/questions`,
        method: 'PUT',
        body: questions.map(toQuestionInput),
        headers: ifMatch(baseVersion),
      }),
      invalidatesTags: draftSaved,
    }),
    deleteQuiz: build.mutation<void, string>({
      query: (id) => ({ url: path`quizzes/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    publishQuiz: build.mutation<QuizDetail, { id: string; baseVersion?: string }>({
      // With the version on screen: the server refuses to publish one saved by someone else since.
      query: ({ id, baseVersion }) => ({
        url: path`quizzes/${id}/publish`,
        method: 'POST',
        headers: ifMatch(baseVersion),
      }),
      invalidatesTags: draftSaved,
    }),
    closeQuiz: build.mutation<QuizDetail, string>({
      query: (id) => ({ url: path`quizzes/${id}/close`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Quiz', id },
        { type: 'Quiz', id: 'LIST' },
        { type: 'Results', id },
      ],
    }),
    duplicateQuiz: build.mutation<QuizDetail, string>({
      query: (id) => ({ url: path`quizzes/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: [{ type: 'Quiz', id: 'LIST' }],
    }),
    saveAsTemplate: build.mutation<{ id: string }, string>({
      query: (id) => ({ url: path`quizzes/${id}/save-as-template`, method: 'POST' }),
      invalidatesTags: [{ type: 'Template', id: 'LIST' }],
    }),
    removeAttempt: build.mutation<void, { quizId: string; attemptId: string }>({
      query: ({ quizId, attemptId }) => ({
        url: path`quizzes/${quizId}/attempts/${attemptId}`,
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
      query: (id) => path`quizzes/${id}/results`,
      providesTags: (_result, _error, id) => [{ type: 'Results', id }],
    }),
    // A mutation, not a link: the server allows 10 a minute per person, and a refused download
    // must say so in the panel instead of failing in the browser's download list. The text stays
    // in the store only until the caller has saved it and called reset().
    downloadResults: build.mutation<{ csv: string; filename: string }, string>({
      query: (id) => ({
        url: path`quizzes/${id}/results.csv`,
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
      query: ({ quizId, attemptId }) => path`quizzes/${quizId}/attempts/${attemptId}`,
      // Part of the results: removing a sheet or new answers refresh it with them.
      providesTags: (_result, _error, { quizId }) => [{ type: 'Results', id: quizId }],
    }),

    // Activity log: owners only (an editor gets 403). Newest first, older pages by `next`.
    audit: build.infiniteQuery<AuditPage, void, string | null>({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: (lastPage) => lastPage.next,
      },
      query: ({ pageParam }) => (pageParam ? `audit?before=${encodeURIComponent(pageParam)}` : 'audit'),
      providesTags: ['Audit'],
    }),

    // Templates
    templates: build.query<TemplateSummary[], void>({
      query: () => 'templates',
      providesTags: [{ type: 'Template', id: 'LIST' }],
    }),
    template: build.query<TemplateDetail, string>({ query: (id) => path`templates/${id}` }),
    deleteTemplate: build.mutation<void, string>({
      query: (id) => ({ url: path`templates/${id}`, method: 'DELETE' }),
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
  useAuditInfiniteQuery,
  useTemplatesQuery,
  useTemplateQuery,
  useDeleteTemplateMutation,
} = api;
