import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { LIVE_CODE } from './company';
import { PARTICIPANT_DEMO } from './server';

interface DemoFrameProps {
  /** Signs in as the owner of the demo company: the demo has no accounts to type in. */
  open: () => Promise<unknown>;
  /** Forgets every change the visitor made. */
  startOver: () => void;
}

const home = () => window.location.assign(import.meta.env.BASE_URL);

/** Says above every page that this is a demo. Not on the presenter screen: that fills a projector. */
export function DemoFrame({ open, startOver }: DemoFrameProps) {
  const { pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  if (pathname.endsWith('/present')) return <Outlet />;
  const signedOut = pathname === '/sign-in' || pathname === '/sign-up';
  return (
    <div className="demo">
      <aside className="demo-bar no-print" aria-label="About this demo">
        {signedOut ? (
          <>
            <p>Demo. There are no accounts here, so do not type a real password.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void open().then(home);
              }}
            >
              Open the demo company
            </button>
          </>
        ) : (
          <>
            <p>
              Demo. The company and its people are made up, and nothing you type leaves this browser.
              {/^\/quizzes\/[^/]+$/.test(pathname) && pathname !== '/quizzes/new'
                ? ` Of all the codes, only ${LIVE_CODE} opens in the participant demo.`
                : ''}
            </p>
            <a href={PARTICIPANT_DEMO} target="_blank" rel="noopener">
              Participant demo
            </a>
            <button
              type="button"
              onClick={() => {
                startOver();
                home();
              }}
            >
              Start over
            </button>
          </>
        )}
      </aside>
      <Outlet />
    </div>
  );
}
