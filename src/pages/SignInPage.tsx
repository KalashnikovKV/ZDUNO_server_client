import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage, useMeQuery, useOptionsQuery, useSignInMutation } from '../api/api';
import { TitlePage } from '../components/TitlePage';
import { useFormCheck } from '../lib/formCheck';
import { safeNext } from '../lib/navigation';
import { Field } from '../ui/Field';
import { PasswordInput } from '../ui/PasswordInput';
import { useDocumentTitle } from '../lib/title';

export function SignInPage() {
  useDocumentTitle('Sign in · ZDUNO');
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { data: me } = useMeQuery();
  const { data: options } = useOptionsQuery();
  const [signIn, { isLoading, error }] = useSignInMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { problems, check, clear } = useFormCheck();

  if (me) return <Navigate to={safeNext(params.get('next'))} replace />;

  return (
    <TitlePage
      form="Z-0"
      name="Organizer sign-in"
      title="Sign in"
      lead="Sign in to manage your company’s quizzes."
    >
      <form
        className="mt-6 grid gap-5"
        noValidate
        onChange={clear}
        onSubmit={(event) => {
          event.preventDefault();
          if (!check(event.currentTarget)) return;
          void signIn({ email, password })
            .unwrap()
            .then(() => navigate(safeNext(params.get('next')), { replace: true }))
            .catch(() => undefined);
        }}
      >
        <Field id="email" label="Work email" error={problems.email}>
          <input
            id="email"
            type="email"
            className="input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </Field>
        <Field id="password" label="Password" error={problems.password}>
          <PasswordInput
            id="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </Field>
        {error ? (
          <p role="alert" className="notice" data-tone="error">
            {errorMessage(error)}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={isLoading}>
          {isLoading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 text-sm text-graphite-soft">
        Forgot the password? The company owner can reset it in Team.
        {options?.allowSignup ? (
          <>
            {' '}
            New to ZDUNO?{' '}
            <Link
              to="/sign-up"
              className="font-medium text-form-strong underline underline-offset-2 pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
            >
              Create a company account
            </Link>
            .
          </>
        ) : null}
      </p>
    </TitlePage>
  );
}
