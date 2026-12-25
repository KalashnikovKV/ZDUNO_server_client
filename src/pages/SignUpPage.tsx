import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { errorDetails, errorMessage, useMeQuery, useOptionsQuery, useSignUpMutation } from '../api/api';
import { TitlePage } from '../components/TitlePage';
import { useFormCheck } from '../lib/formCheck';
import { Field } from '../ui/Field';
import { PasswordInput } from '../ui/PasswordInput';

export function SignUpPage() {
  const navigate = useNavigate();
  // A profile left from a session that ended (401) does not count as signed in.
  const { data: me, error: meError } = useMeQuery();
  const { data: options, isLoading: loadingOptions } = useOptionsQuery();
  const [signUp, { isLoading, error }] = useSignUpMutation();
  const [form, setForm] = useState({ companyName: '', name: '', email: '', password: '' });
  const { problems, check, clear } = useFormCheck();
  const fieldError = (path: string, id = path) =>
    problems[id] ?? errorDetails(error).find((detail) => detail.path === path)?.message;
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  if (me && !meError) return <Navigate to="/quizzes" replace />;
  if (!loadingOptions && options && !options.allowSignup) {
    return (
      <TitlePage
        form="Z-1"
        name="Company account"
        title="Accounts are created by owners"
        lead="Ask the owner of your company account to add you in Team."
      >
        <Link to="/sign-in" className="btn btn-secondary mt-6">
          Back to sign in
        </Link>
      </TitlePage>
    );
  }

  return (
    <TitlePage
      form="Z-1"
      name="Company account"
      title="Create a company account"
      lead="You become its owner and can invite teammates later."
    >
      <form
        className="mt-6 grid gap-5"
        noValidate
        onChange={clear}
        onSubmit={(event) => {
          event.preventDefault();
          if (!check(event.currentTarget)) return;
          void signUp(form)
            .unwrap()
            .then(() => navigate('/quizzes', { replace: true }))
            .catch(() => undefined);
        }}
      >
        <Field
          id="company"
          label="Company name"
          error={fieldError('companyName', 'company')}
          hint="Participants see it above every quiz."
        >
          <input
            id="company"
            className="input"
            value={form.companyName}
            onChange={set('companyName')}
            maxLength={80}
            required
            autoComplete="organization"
          />
        </Field>
        <Field id="name" label="Your name" error={fieldError('name')}>
          <input
            id="name"
            className="input"
            value={form.name}
            onChange={set('name')}
            maxLength={80}
            required
            autoComplete="name"
          />
        </Field>
        <Field id="email" label="Work email" error={fieldError('email')}>
          <input
            id="email"
            type="email"
            className="input"
            value={form.email}
            onChange={set('email')}
            required
            autoComplete="email"
          />
        </Field>
        <Field
          id="password"
          label="Password"
          error={fieldError('password')}
          hint="At least 10 characters. A short sentence works well."
        >
          <PasswordInput
            id="password"
            value={form.password}
            onChange={set('password')}
            minLength={10}
            required
            autoComplete="new-password"
          />
        </Field>
        {error && !errorDetails(error).length ? (
          <p role="alert" className="notice" data-tone="error">
            {errorMessage(error)}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={isLoading}>
          {isLoading ? 'Creating…' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-sm text-graphite-soft">
        Already have an account?{' '}
        <Link to="/sign-in" className="font-medium text-form-strong underline underline-offset-2">
          Sign in
        </Link>
        .
      </p>
    </TitlePage>
  );
}
