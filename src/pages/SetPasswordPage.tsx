import { useNavigate } from 'react-router-dom';
import { useMeQuery } from '../api/api';
import { CenteredSheet } from '../components/CenteredSheet';
import { PasswordForm } from '../components/PasswordForm';

/** The first stop for a teammate who signed in with the owner's temporary password. */
export function SetPasswordPage() {
  const navigate = useNavigate();
  const { refetch } = useMeQuery();
  return (
    <CenteredSheet
      title="Set your own password"
      lead="The password you received works once. Set your own to continue."
      wide
    >
      <div className="mt-6">
        <PasswordForm
          currentLabel="Temporary password"
          submitLabel="Save and continue"
          onDone={() => void refetch().then(() => navigate('/quizzes', { replace: true }))}
        />
      </div>
    </CenteredSheet>
  );
}
