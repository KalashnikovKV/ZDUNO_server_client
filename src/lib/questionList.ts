import { useEffect, useRef, useState, type RefObject } from 'react';
import type { QuestionType } from '../api/types';
import { blankQuestion, MAX_QUESTIONS, move, newKey, type DraftQuestion } from './editor';

/** Where focus goes once the list has changed under it. */
type FocusTarget = { key: string; on: 'up' | 'down' | 'prompt' } | 'undo';

/**
 * Adding, moving, copying and deleting the questions of a draft, which one is open, and where focus
 * goes after each: the button pressed may have moved or gone, and focus must not fall back to the
 * top of the page.
 */
export function useQuestionList(
  questions: DraftQuestion[],
  setQuestions: (update: (questions: DraftQuestion[]) => DraftQuestion[]) => void,
  sheetRef: RefObject<HTMLElement | null>,
) {
  const [openKey, setOpenKey] = useState(() => questions[0]?.key);
  // The question deleted last, so Undo can put it back where it was.
  const [deleted, setDeleted] = useState<{ question: DraftQuestion; index: number } | null>(null);
  // Said by a screen reader after a change that is only seen: a question moved.
  const [announcement, setAnnouncement] = useState('');
  const focusNext = useRef<FocusTarget | null>(null);
  const full = questions.length >= MAX_QUESTIONS;

  useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    focusNext.current = null;
    const sheet = sheetRef.current;
    if (next === 'undo') {
      // The Undo button is under the title on wide screens, in the bottom bar on phones.
      sheet?.parentElement?.querySelector<HTMLElement>('[data-undo]')?.focus();
      return;
    }
    const item = sheet?.querySelector<HTMLElement>(`li[data-key="${next.key}"]`);
    if (!item) return;
    if (next.on === 'prompt') {
      item.querySelector<HTMLElement>('[data-prompt]')?.focus();
      return;
    }
    // At the top or bottom of the list the pressed button is disabled: take the other one.
    const pressed = item.querySelector<HTMLButtonElement>(`[data-move="${next.on}"]`);
    const other = item.querySelector<HTMLButtonElement>(`[data-move="${next.on === 'up' ? 'down' : 'up'}"]`);
    (pressed && !pressed.disabled ? pressed : other)?.focus();
  }, [questions, sheetRef]);

  /** Puts a question at an index and opens it for writing. */
  function insert(question: DraftQuestion, index: number) {
    focusNext.current = { key: question.key, on: 'prompt' };
    setOpenKey(question.key);
    setQuestions((qs) => [...qs.slice(0, index), question, ...qs.slice(index)]);
  }

  return {
    // A deleted question cannot stay open: the first one takes its place.
    open: questions.find((question) => question.key === openKey) ?? questions[0],
    show: setOpenKey,
    full,
    deleted,
    forgetDeleted: () => setDeleted(null),
    announcement,

    add: (type: QuestionType) => insert(blankQuestion(type), questions.length),
    duplicate: (question: DraftQuestion, index: number) => insert({ ...question, key: newKey() }, index + 1),
    change: (next: DraftQuestion) => setQuestions((qs) => qs.map((q) => (q.key === next.key ? next : q))),
    move: (question: DraftQuestion, index: number, direction: -1 | 1) => {
      focusNext.current = { key: question.key, on: direction < 0 ? 'up' : 'down' };
      setAnnouncement(`Question moved to position ${index + direction + 1} of ${questions.length}.`);
      setQuestions((qs) => move(qs, index, index + direction));
    },
    remove: (question: DraftQuestion, index: number) => {
      // Focus goes to Undo, right where the deletion is reported: one key brings the question back.
      focusNext.current = 'undo';
      setOpenKey((questions[index + 1] ?? questions[index - 1])?.key);
      setDeleted({ question, index });
      setQuestions((qs) => qs.filter((q) => q.key !== question.key));
    },
    undo: () => {
      if (!deleted || full) return;
      setDeleted(null);
      insert(deleted.question, deleted.index);
    },
  };
}

export type QuestionList = ReturnType<typeof useQuestionList>;
