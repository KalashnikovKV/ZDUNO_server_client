import { useSessionsQuery, useSignOutOthersMutation } from '../api/api';
import { errorMessage } from '../api/errors';
import { plural } from '../lib/format';
import { ErrorNotice } from '../ui/ErrorNotice';

/** Where else this person is signed in, and a way to end those sessions (a lost laptop, a shared PC). */
export function OtherDevices() {
  const { data, error } = useSessionsQuery();
  const [signOut, { data: done, isLoading, error: signOutError, reset }] = useSignOutOthersMutation();
  const others = data?.otherDevices;
  return (
    <section aria-labelledby="devices-title" className="border-t border-line py-7">
      <h2 id="devices-title" className="mb-2 text-2xl">
        Other devices
      </h2>
      {error ? (
        <ErrorNotice>{errorMessage(error)}</ErrorNotice>
      ) : others === undefined ? (
        <p className="text-ink-soft">Checking…</p>
      ) : others === 0 ? (
        <p className="text-ink-soft">You are signed in only on this device.</p>
      ) : (
        <>
          <p className="max-w-prose">
            You are also signed in on {plural(others, 'other device')}. If one of them is not yours any more,
            a shared computer or a lost phone, sign them out. This device stays signed in.
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-4"
            disabled={isLoading}
            onClick={() => {
              reset();
              void signOut();
            }}
          >
            Sign out other devices
          </button>
        </>
      )}
      {done && done.signedOut > 0 ? (
        <p role="status" className="mt-3 text-small text-ink">
          Signed out on {plural(done.signedOut, 'device')}.
        </p>
      ) : null}
      {signOutError ? (
        <p role="alert" className="mt-3 text-small text-wrong">
          {errorMessage(signOutError)}
        </p>
      ) : null}
    </section>
  );
}
