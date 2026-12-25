import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useMeQuery, useSignOutMutation } from '../api/api';
import { Logo } from '../ui/Logo';

const NAV = [
  { to: '/quizzes', label: 'Quizzes' },
  { to: '/templates', label: 'Templates' },
  { to: '/team', label: 'Team' },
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
      <header className="border-b-2 border-graphite bg-sheet">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 pt-3 sm:px-8">
          {/* One name for the whole link, starting with what is shown, so speech input can still
              say "click ZDUNO". */}
          <Link
            to="/quizzes"
            className="flex min-w-0 items-baseline gap-3 pb-3"
            aria-label={`ZDUNO, ${me?.company.name ?? ''}, all quizzes`}
          >
            <Logo className="text-[1.75rem]" />
            <span className="condensed truncate text-graphite-soft">{me?.company.name}</span>
          </Link>
          <nav
            aria-label="Main"
            // Below 360 px wide (a 320 px phone) the four tabs are narrower so that Account still fits.
            className="order-last -mb-0.5 flex w-full gap-0 overflow-x-auto min-[360px]:gap-1 md:order-none md:w-auto"
          >
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `condensed whitespace-nowrap border-b-[3px] px-1.5 pb-2.5 pt-1 text-base font-semibold min-[360px]:px-2.5 min-[360px]:text-lg ${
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
          <div className="ml-auto flex items-center gap-3 pb-3">
            <span className="hidden text-sm text-graphite-soft sm:inline">{me?.user.name}</span>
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
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-2 py-5 sm:px-8 sm:py-9">
        <Outlet />
      </main>
    </div>
  );
}
