import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMeQuery, useSignOutMutation } from '../api/api';
import { errorMessage } from '../api/errors';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Logo } from '../ui/Logo';

// Activity is the owners' log: an editor would only meet a page saying so.
const NAV = [
  { to: '/quizzes', label: 'Quizzes' },
  { to: '/templates', label: 'Templates' },
  { to: '/team', label: 'Team' },
  { to: '/activity', label: 'Activity', ownerOnly: true },
  { to: '/account', label: 'Account' },
];

/** The signed-in pages: the menu at the side (on top on a phone or a tablet) and the page. */
export function Shell() {
  const { data: me } = useMeQuery();
  const [signOut, signingOut] = useSignOutMutation();
  const navigate = useNavigate();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[13.75rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="btn btn-primary sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
      >
        Skip to content
      </a>
      <header className="no-print menu px-3 pt-4 pb-2 lg:min-h-dvh lg:px-4 lg:py-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 lg:sticky lg:top-7 lg:min-h-[calc(100dvh-3.5rem)] lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-7">
          {/* One name for the whole link, starting with what is shown, so speech input can still
              say "click ZDUNO". */}
          <Link
            to="/quizzes"
            className="rounded-xl px-1 py-1 lg:px-4"
            aria-label={`ZDUNO, ${me?.company.name ?? ''}, all quizzes`}
          >
            <Logo className="text-[1.75rem]" />
          </Link>
          <nav
            aria-label="Main"
            className="order-last flex w-full flex-wrap sm:gap-1 lg:order-none lg:flex-col lg:flex-nowrap"
          >
            {NAV.filter((item) => !item.ownerOnly || me?.user.role === 'owner').map((item) => (
              <NavLink key={item.to} to={item.to} className="menu-item">
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-4 lg:mt-auto lg:ml-0 lg:block lg:px-4">
            <dl className="min-w-0 text-right text-small leading-snug lg:text-left lg:text-base">
              <dt className="sr-only">Organizer</dt>
              <dd className="line-clamp-2 font-semibold break-words">{me?.user.name}</dd>
              <dt className="sr-only">Company</dt>
              <dd className="line-clamp-2 break-words text-[#c9cedc]">{me?.company.name}</dd>
            </dl>
            <button
              type="button"
              className="btn btn-quiet -mx-3 font-normal"
              disabled={signingOut.isLoading}
              onClick={() => {
                void signOut()
                  .unwrap()
                  .then(() => navigate('/sign-in', { replace: true }))
                  // The notice below says that the session is still open.
                  .catch(() => undefined);
              }}
            >
              Sign out
            </button>
          </div>
          {signingOut.error ? (
            <ErrorNotice className="w-full text-small lg:-mt-4 lg:px-3">
              You are still signed in on this device. {errorMessage(signingOut.error)}
            </ErrorNotice>
          ) : null}
        </div>
      </header>
      <main id="main" className="w-full max-w-[77.5rem] min-w-0 px-4 py-6 sm:px-9 sm:pt-8 sm:pb-14">
        <Outlet />
      </main>
    </div>
  );
}
