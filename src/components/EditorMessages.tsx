import { useState } from 'react';
import type { DraftEditor } from '../lib/draftEditor';
import { MAX_QUESTIONS } from '../lib/editor';
import { clip, plural } from '../lib/format';
import type { QuestionList } from '../lib/questionList';
import type { useTemplateSaver } from '../lib/templateSaver';

/** What has to be said about saving a draft: what blocks it, what failed, what can be undone. */
export function EditorMessages({
  editor,
  list,
  template,
  revealed,
  onReveal,
  onReload,
}: {
  editor: DraftEditor;
  list: QuestionList;
  template: ReturnType<typeof useTemplateSaver>;
  /** Save or Publish was refused: the unfinished questions are marked. */
  revealed: boolean;
  onReveal: () => void;
  /** Starts the editor again from the server's version. */
  onReload: () => Promise<void>;
}) {
  const [reloading, setReloading] = useState(false);
  const { conflict, refusals } = editor;
  const { deleted } = list;
  const unfinished = editor.unfinished.size;
  return (
    <>
      {revealed && (unfinished || editor.untitled) ? (
        <div className="notice mt-3 text-small" data-tone="error">
          <p>
            {editor.untitled
              ? 'Give the quiz a title first.'
              : `Finish ${plural(unfinished, 'question')} first: the problems are listed under ${unfinished === 1 ? 'it' : 'each one'}.`}
          </p>
          <button type="button" className="btn btn-quiet -ml-3" onClick={onReveal}>
            Show me
          </button>
        </div>
      ) : null}
      {conflict ? (
        <div role="alert" className="notice mt-3 text-small" data-tone="error">
          <p>
            {conflict.published
              ? 'A colleague published this quiz meanwhile, so it can no longer be edited.'
              : conflict.message}
          </p>
          <button
            type="button"
            className="btn btn-quiet -ml-3"
            disabled={reloading}
            onClick={() => {
              // The editor starts again from their version (a remount, not a navigation).
              setReloading(true);
              void onReload().finally(() => setReloading(false));
            }}
          >
            {reloading
              ? 'Loading…'
              : conflict.published
                ? 'Open the published quiz'
                : 'Load the other version'}
          </button>
        </div>
      ) : refusals.general ? (
        <p role="alert" className="notice mt-3 text-small" data-tone="error">
          {refusals.general}
        </p>
      ) : refusals.other.length ? (
        <div role="alert" className="notice mt-3 text-small" data-tone="error">
          {refusals.other.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      ) : null}
      {template.notice ? (
        <p role="status" className="notice mt-3 text-small">
          {template.notice}
        </p>
      ) : template.error ? (
        <p role="alert" className="notice mt-3 text-small" data-tone="error">
          {template.error}
        </p>
      ) : null}
      <div role="status">
        {deleted ? (
          <div className="notice mt-3 text-small">
            <p>
              Question {deleted.index + 1} deleted
              {deleted.question.prompt.trim() ? `: “${clip(deleted.question.prompt.trim())}”` : ''}.
            </p>
            {list.full ? (
              <p className="text-ink-soft">
                The quiz has {MAX_QUESTIONS} questions, the most it can hold: delete one to bring this back.
              </p>
            ) : (
              <button type="button" className="btn btn-quiet -ml-3" data-undo onClick={list.undo}>
                Undo
              </button>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}
