import { useNavigate } from 'react-router-dom';
import { useMeQuery } from '../api/api';
import { TitlePage } from '../components/TitlePage';
import { PasswordForm } from '../components/PasswordForm';

/** The first stop for a teammate who signed in with the owner's temporary password. */
export function SetPasswordPage() {
  const navigate = useNavigate();
  const { data: me, refetch } = useMeQuery();
  return (
    <TitlePage
      form="Z-2"
      name="Own password"
      title="Set your own password"
      lead={`Welcome to ${me?.company.name ?? 'ZDUNO'}. The password you received works only once.`}
    >
      <div className="mt-6">
        <PasswordForm
          currentLabel="Temporary password"
          submitLabel="Save and continue"
          onDone={() => void refetch().then(() => navigate('/quizzes', { replace: true }))}
        />
      </div>
    </TitlePage>
  );
}
