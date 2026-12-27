import { useMemo, useRef, useState } from 'react';
import { usePublishQuizMutation, useSaveQuestionsMutation, useUpdateQuizMutation } from '../api/api';
import { errorCode, errorDetails, errorMessage, errorStatus, type AnyError } from '../api/errors';
import type { QuizDetail } from '../api/types';
import {
  draftOf,
  questionsDiffer,
  settingsDiffer,
  settingsOf,
  snapshot,
  type Draft,
  type Snapshot,
} from './draft';
import { problemsOf, questionIndexOf, type DraftQuestion } from './editor';

/** A newer version from a colleague (412) or a quiz they published meanwhile (409 quiz_locked). */
const isConflict = (error: AnyError) =>
  errorStatus(error) === 412 || (errorStatus(error) === 409 && errorCode(error) === 'quiz_locked');

/** The settings as the messages of the editor name them. */
const FIELD_NAMES: Readonly<Record<string, string>> = {
  title: 'Title',
  description: 'Description',
  timeLimitSeconds: 'Time limit',
  passPercent: 'Pass mark',
  feedback: 'When people see their marks',
};

/**
 * The draft being edited and its way to the server: what is unsaved, what the server refused, and
 * whether a colleague changed the quiz meanwhile. Knows nothing of the page: no focus, no dialogs.
 */
export function useDraftEditor(quiz: QuizDetail) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(quiz));
  const [saved, setSaved] = useState(() => snapshot(draft));
  const [updateQuiz, updating] = useUpdateQuizMutation();
  const [saveQuestions, savingQuestions] = useSaveQuestionsMutation();
  const [publishQuiz, publishing] = usePublishQuizMutation();
  // The server's version this draft is based on; saves send it so a colleague's newer save is
  // not overwritten (412 draft_changed).
  const version = useRef(quiz.updatedAt);
  // The server names questions by position in the list that was sent. Positions change when
  // questions move, so its messages are pinned to the keys of the questions as they were sent.
  const [sentKeys, setSentKeys] = useState<readonly string[]>([]);

  const current = snapshot(draft);
  const savedState = useMemo(() => JSON.parse(saved) as Snapshot, [saved]);
  const now = useMemo(() => JSON.parse(current) as Snapshot, [current]);

  const settingsProblems = errorDetails(updating.error);
  const questionProblems = errorDetails(savingQuestions.error);
  const problemsByQuestion = new Map<string, string[]>();
  for (const { path, message } of questionProblems) {
    const index = questionIndexOf(path);
    const key = index === null ? undefined : sentKeys[index];
    if (key) problemsByQuestion.set(key, [...(problemsByQuestion.get(key) ?? []), message]);
  }

  const saveError = updating.error ?? savingQuestions.error;
  // Saving or publishing found a newer version from a colleague, or the quiz they published
  // meanwhile: either way the editor offers the server's version.
  const conflict = [publishing.error, saveError].find(isConflict);

  /** Sends what changed; false: refused, and the problems below say why. */
  async function send(): Promise<boolean> {
    try {
      if (settingsDiffer(savedState, now)) {
        const updated = await updateQuiz({
          id: quiz.id,
          ...settingsOf(now),
          baseVersion: version.current,
        }).unwrap();
        version.current = updated.updatedAt;
      }
      if (questionsDiffer(savedState, now)) {
        setSentKeys(draft.questions.map((question) => question.key));
        const updated = await saveQuestions({
          id: quiz.id,
          questions: now.questions,
          baseVersion: version.current,
        }).unwrap();
        version.current = updated.updatedAt;
      }
      setSaved(current);
      return true;
    } catch {
      return false;
    }
  }

  async function publish(): Promise<'published' | 'conflict' | 'refused'> {
    try {
      await publishQuiz({ id: quiz.id, baseVersion: version.current }).unwrap();
      return 'published';
    } catch (error) {
      return isConflict(error as AnyError) ? 'conflict' : 'refused';
    }
  }

  return {
    draft,
    change: (patch: Partial<Draft>) => setDraft((latest) => ({ ...latest, ...patch })),
    setQuestions: (update: (questions: DraftQuestion[]) => DraftQuestion[]) =>
      setDraft((latest) => ({ ...latest, questions: update(latest.questions) })),

    dirty: current !== saved,
    untitled: !draft.title.trim(),
    unfinished: new Set(
      draft.questions.filter((question) => problemsOf(question).length > 0).map((question) => question.key),
    ) as ReadonlySet<string>,
    maxScore: draft.questions.reduce((sum, q) => sum + (Number.isInteger(q.points) ? q.points : 0), 0),
    // The server compared the saved questions with the template; edited since, they may differ.
    fromTemplateAsIs: quiz.templateUnchanged && !questionsDiffer(savedState, now),

    saving: updating.isLoading || savingQuestions.isLoading,
    send,
    /** An error from an earlier save must not outlive it (nor hide a conflict found later). */
    forgetSaveErrors: () => {
      updating.reset();
      savingQuestions.reset();
    },
    forgetSettingsError: () => {
      if (updating.error) updating.reset();
    },

    publishing: publishing.isLoading,
    publish,
    publishError:
      publishing.error && !isConflict(publishing.error) ? errorMessage(publishing.error) : undefined,

    /** The server's words, sorted by where they are shown. */
    refusals: {
      byQuestion: problemsByQuestion as ReadonlyMap<string, string[]>,
      idLabel: settingsProblems.find((detail) => detail.path === 'participantIdLabel')?.message,
      // The title, description or time limit, or the list as a whole: no question shows them.
      other: [
        ...settingsProblems.filter((detail) => detail.path !== 'participantIdLabel'),
        ...questionProblems.filter((detail) => questionIndexOf(detail.path) === null),
      ].map((detail) => `${FIELD_NAMES[detail.path] ?? 'Questions'}: ${detail.message}`),
      /** A failure that names no field: no connection, a server error. */
      general: saveError && !errorDetails(saveError).length ? errorMessage(saveError) : undefined,
    },
    conflict: conflict && {
      published: errorCode(conflict) === 'quiz_locked',
      message: errorMessage(conflict),
    },
  };
}

export type DraftEditor = ReturnType<typeof useDraftEditor>;
