import { Link } from 'react-router-dom';
import { PageSheet } from '../components/PageSheet';

export function NotFoundPage() {
  return (
    <PageSheet title="Nothing at this address">
      <div className="py-8">
        <p className="text-ink-soft">This address does not lead anywhere in the panel.</p>
        <Link to="/quizzes" className="btn btn-secondary mt-5">
          Back to all quizzes
        </Link>
      </div>
    </PageSheet>
  );
}
