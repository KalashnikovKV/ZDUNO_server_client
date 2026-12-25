import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMeQuery, useSignOutMutation } from '../api/api';
import { Logo } from '../ui/Logo';

// Activity is the owners' log: an editor would only meet a page saying so.
const NAV = [
  { to: '/quizzes', label: 'Quizzes' },
  { to: '/templates', label: 'Templates' },
  { to: '/team', label: 'Team' },
  { to: '/activity', label: 'Activity', ownerOnly: true },
  { to: '/account', label: 'Account' },
];

export function Shell() {
  const { data: me } = useMeQuery();
  const [signOut, signingOut] = useSignOutMutation();
  const navigate = useNavigate();

  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 btn btn-primary"
      >
        Skip to content
      </a>
      <header className="no-print shell-head bg-sheet">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-x-6 gap-y-2 px-4 pt-3 sm:px-8">
          {/* One name for the whole link, starting with what is shown, so speech input can still
              say "click ZDUNO". */}
          <Link to="/quizzes" className="pb-1" aria-label={`ZDUNO, ${me?.company.name ?? ''}, all quizzes`}>
            <Logo className="text-[1.75rem]" />
          </Link>
          {/* On a phone the company and organizer get a row of their own under the logo, and on a
              tablet the tabs move to the next row, so neither name is cut to a few letters. */}
          <dl className="order-1 grid min-w-0 flex-1 basis-full grid-cols-2 gap-x-4 pb-1 sm:order-none sm:basis-0 sm:max-w-md">
            <div className="shell-field">
              <dt className="shell-field-label">Company</dt>
              <dd className="shell-field-value">{me?.company.name}</dd>
            </div>
            <div className="shell-field">
              <dt className="shell-field-label">Organizer</dt>
              <dd className="shell-field-value">{me?.user.name}</dd>
            </div>
          </dl>
          <div className="ml-auto flex items-center pb-1 lg:order-last">
            <button
              type="button"
              className="btn btn-quiet"
              disabled={signingOut.isLoading}
              onClick={() => {
                void signOut().finally(() => void navigate('/sign-in', { replace: true }));
              }}
            >
              Sign out
            </button>
          </div>
          <nav
            aria-label="Main"
            // On a phone the five tabs of an owner (Activity is theirs only) share one row: the type
            // and the padding shrink with the width, so Account still fits on a 320 px screen.
            className="order-last flex w-full gap-0 overflow-x-auto sm:gap-1 lg:order-none lg:w-auto"
          >
            {NAV.filter((item) => !item.ownerOnly || me?.user.role === 'owner').map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `condensed whitespace-nowrap border-b-[3px] px-1 pb-2.5 pt-1 text-sm font-semibold min-[360px]:text-base min-[390px]:px-1.5 sm:px-2.5 sm:text-lg ${
                    isActive
                      ? 'border-graphite text-graphite'
                      : 'border-transparent text-form-strong hover:border-form-line'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-2 py-5 sm:px-8 sm:py-9">
        <Outlet />
      </main>
    </div>
  );
}
