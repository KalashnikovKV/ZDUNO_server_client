import type { DraftQuestion } from '../lib/editor';

/** The list of a draft's questions beside the open one, on a wide screen. */
export function QuestionNav({
  questions,
  openKey,
  unfinished,
  onOpen,
}: {
  questions: DraftQuestion[];
  openKey?: string;
  unfinished: ReadonlySet<string>;
  onOpen: (key: string) => void;
}) {
  return (
    <nav aria-label="Questions of the quiz">
      <ol className="-m-1 grid max-h-[32rem] gap-1 overflow-y-auto p-1">
        {questions.map((question, index) => (
          <li key={question.key}>
            <button
              type="button"
              className="question-link"
              aria-current={question.key === openKey ? 'true' : undefined}
              onClick={() => onOpen(question.key)}
            >
              <span className="q-num">{index + 1}</span>{' '}
              <span className="min-w-0">
                <span className="line-clamp-2 break-words">{question.prompt.trim() || 'New question'}</span>{' '}
                {unfinished.has(question.key) ? (
                  <span className="block text-small font-normal">Not finished</span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
