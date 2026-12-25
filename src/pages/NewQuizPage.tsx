import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage, useCreateQuizMutation } from '../api/api';
import { PageSheet } from '../components/PageSheet';
import { TemplateList } from '../components/TemplateList';
import { duration, TIME_LIMITS } from '../lib/format';
import { Field } from '../ui/Field';
import { useDocumentTitle } from '../lib/title';

export function NewQuizPage() {
  useDocumentTitle('New quiz · ZDUNO');
  const navigate = useNavigate();
  const [create, { isLoading, error }] = useCreateQuizMutation();
  const [title, setTitle] = useState('');
  const [limit, setLimit] = useState(300);

  return (
    <PageSheet title="New quiz">
      <section aria-labelledby="templates-title">
        <div className="px-5 pb-2 pt-7 sm:px-8">
          <h2 id="templates-title" className="text-2xl">
            From a template
          </h2>
          <p className="text-graphite-soft">The draft gets the template’s questions and answer key.</p>
        </div>
        <TemplateList />
      </section>
      <section aria-labelledby="blank-title" className="border-t-2 border-graphite px-5 py-7 sm:px-8">
        <h2 id="blank-title" className="text-2xl">
          Or start from a blank sheet
        </h2>
        <p className="text-graphite-soft">Name the quiz now; questions come next.</p>
        <form
          className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void create({ title, timeLimitSeconds: limit })
              .unwrap()
              .then((quiz) => navigate(`/quizzes/${quiz.id}`))
              .catch(() => undefined);
          }}
        >
          <Field id="title" label="Title">
            <input
              id="title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
              placeholder="Week 1 onboarding check"
            />
          </Field>
          <Field id="limit" label="Time limit for the whole quiz">
            <select
              id="limit"
              className="input"
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              {TIME_LIMITS.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {duration(seconds)}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" className="btn btn-primary" disabled={isLoading || !title.trim()}>
            Create draft
          </button>
        </form>
        {error ? (
          <p role="alert" className="notice mt-4 max-w-2xl" data-tone="error">
            {errorMessage(error)}
          </p>
        ) : null}
      </section>
    </PageSheet>
  );
}
