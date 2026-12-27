import { useState } from 'react';
import { Loading } from '../ui/Loading';
import { useNavigate } from 'react-router-dom';
import {
  useCreateFromTemplateMutation,
  useDeleteTemplateMutation,
  useTemplateQuery,
  useTemplatesQuery,
} from '../api/api';
import { errorMessage } from '../api/errors';
import type { TemplateSummary } from '../api/types';
import { duration, plural } from '../lib/format';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { KeyPreview } from './KeyPreview';
import { ErrorNotice } from '../ui/ErrorNotice';

/**
 * Built-in and company templates: preview the answer key, start a quiz, delete your own.
 * `headingLevel` keeps the outline in order: 2 right under the page title, 3 under a section.
 */
export function TemplateList({ headingLevel = 3 }: { headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const { data: templates, error, isLoading } = useTemplatesQuery();
  const [open, setOpen] = useState<string | null>(null);
  const [create, creating] = useCreateFromTemplateMutation();
  const [remove, removing] = useDeleteTemplateMutation();
  const [toDelete, setToDelete] = useState<TemplateSummary | null>(null);
  const navigate = useNavigate();

  if (error) {
    return <ErrorNotice className="mt-5">{errorMessage(error)}</ErrorNotice>;
  }
  if (isLoading || !templates) return <Loading />;

  return (
    <>
      {creating.error ? <ErrorNotice className="mt-5">{errorMessage(creating.error)}</ErrorNotice> : null}
      <ul>
        {templates.map((template) => (
          <li key={template.id} className="border-b border-line py-4">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
              <div className="min-w-0 max-w-[60ch]">
                <Heading className="text-xl">{template.title}</Heading>
                {template.description ? <p className="text-ink-soft">{template.description}</p> : null}
                <p className="mt-1 text-small text-ink-soft">
                  {template.source === 'company' ? 'Saved by your team' : 'Built into ZDUNO'},{' '}
                  {plural(template.questionCount, 'question')}, {duration(template.timeLimitSeconds)}
                  {template.passPercent === null ? '' : `, pass mark ${template.passPercent}%`}
                </p>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-2 sm:gap-2">
                <button
                  type="button"
                  className="btn btn-quiet max-sm:px-0!"
                  aria-expanded={open === template.id}
                  aria-label={`${open === template.id ? 'Hide' : 'Show'} questions of ${template.title}`}
                  onClick={() => setOpen(open === template.id ? null : template.id)}
                >
                  {open === template.id ? 'Hide questions' : 'Show questions'}
                </button>
                {template.source === 'company' ? (
                  <button
                    type="button"
                    className="btn btn-quiet max-sm:px-0!"
                    aria-label={`Delete template ${template.title}`}
                    onClick={() => setToDelete(template)}
                  >
                    Delete
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={creating.isLoading}
                  aria-label={`Use template ${template.title}`}
                  onClick={() => {
                    void create({ templateId: template.id })
                      .unwrap()
                      .then((quiz) => navigate(`/quizzes/${quiz.id}`))
                      .catch(() => undefined);
                  }}
                >
                  Use template
                </button>
              </div>
            </div>
            {open === template.id ? <TemplatePreview id={template.id} /> : null}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this template?"
        confirmLabel="Delete template"
        tone="danger"
        busy={removing.isLoading}
        error={removing.error ? errorMessage(removing.error) : undefined}
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (!toDelete) return;
          void remove(toDelete.id)
            .unwrap()
            .then(() => setToDelete(null))
            .catch(() => undefined);
        }}
      >
        “{toDelete?.title}” disappears for your whole team. Quizzes made from it stay as they are.
      </ConfirmDialog>
    </>
  );
}

function TemplatePreview({ id }: { id: string }) {
  const { data, error, isLoading } = useTemplateQuery(id);
  if (error) return <p className="mt-3 text-wrong">{errorMessage(error)}</p>;
  if (isLoading || !data) return <Loading className="mt-3" />;
  return <KeyPreview questions={data.questions} className="mt-4" />;
}
