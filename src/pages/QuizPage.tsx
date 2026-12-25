import { useState } from 'react';
import { Loading } from '../ui/Loading';
import { Link, useParams } from 'react-router-dom';
import { errorMessage, errorStatus, useQuizQuery } from '../api/api';
import { Editor } from '../components/Editor';
import { Overview } from '../components/Overview';
import { PageSheet } from '../components/PageSheet';
import { useDocumentTitle } from '../lib/title';

export function QuizPage() {
  const id = useParams().id ?? '';
  const valid = /^[0-9a-f-]{36}$/i.test(id);
  const { data: quiz, error, isLoading, refetch } = useQuizQuery(id, { skip: !valid });
  // Bumped to start the editor again from the server's version (someone else saved meanwhile).
  const [generation, setGeneration] = useState(0);
  // Set when this page published the quiz: the live page then takes focus and says so.
  const [justPublished, setJustPublished] = useState(false);
  useDocumentTitle(quiz ? `${quiz.title} · ZDUNO` : undefined);

  if (!valid || errorStatus(error) === 404 || errorStatus(error) === 400) {
    return (
      <PageSheet title="Quiz not found">
        <div className="px-5 py-8 sm:px-8">
          <p className="text-graphite-soft">It may have been deleted, or it belongs to another company.</p>
          <Link to="/quizzes" className="btn btn-secondary mt-5">
            All quizzes
          </Link>
        </div>
      </PageSheet>
    );
  }
  if (error) {
    return (
      <p role="alert" className="notice" data-tone="error">
        {errorMessage(error)}
      </p>
    );
  }
  if (isLoading || !quiz) return <Loading />;
  // The editor keeps its own draft; a new key resets it when another quiz opens or reloads.
  return quiz.status === 'draft' ? (
    <Editor
      key={`${quiz.id}:${generation}`}
      quiz={quiz}
      onReload={async () => {
        await refetch();
        setGeneration((count) => count + 1);
      }}
      onPublished={() => setJustPublished(true)}
    />
  ) : (
    <Overview quiz={quiz} justPublished={justPublished} />
  );
}
