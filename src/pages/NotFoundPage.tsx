import { Link } from 'react-router-dom';
import { PageSheet } from '../components/PageSheet';

export function NotFoundPage() {
  return (
    <PageSheet title="No form at this address.">
      <div className="px-5 py-8 sm:px-8">
        <p className="text-graphite-soft">This address does not lead anywhere in the panel.</p>
        <Link to="/quizzes" className="btn btn-secondary mt-5">
          Back to all quizzes
        </Link>
      </div>
    </PageSheet>
  );
}
