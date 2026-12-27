import '@fontsource-variable/rubik/wght.css';
import '../src/styles/zduno.css';
import '../src/styles/panel.css';
import '../src/styles/present.css';
import '../src/styles/print.css';
import './demo.css';
import { setupListeners } from '@reduxjs/toolkit/query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { applyMode, MODE_KEY, storedMode } from '../src/lib/mode';
import { routes } from '../src/routes';
import { makeStore } from '../src/store';
import { DemoFrame } from './DemoFrame';
import { createDemoServer, DEMO_EMAIL } from './server';

/* The demo's entry instead of src/main.tsx (vite.config.ts, mode "demo"): the same panel and pages,
   with every request answered in the page. */

/** Long enough to see "Saving…", short enough not to wait. */
const DELAY_MS = 120;

const { handle, startOver } = createDemoServer(window.localStorage);
window.fetch = async (input, init) => {
  const request = new Request(input, init);
  await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
  return handle(request);
};
const open = () =>
  fetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: DEMO_EMAIL, password: 'demo' }),
  });

applyMode(storedMode());
window.addEventListener('storage', (event) => {
  if (event.key === MODE_KEY || event.key === null) applyMode(storedMode());
});

const root = document.getElementById('root');
if (!root) throw new Error('No #root element in index.html');

const store = makeStore();
setupListeners(store.dispatch);

// Straight to the first page: the panel's own redirect from "/" would move focus to its heading,
// and a visitor who has only just arrived would see the frame of it.
const base = import.meta.env.BASE_URL;
if (window.location.pathname === base) window.history.replaceState(null, '', `${base}quizzes`);

const router = createBrowserRouter(
  [{ element: <DemoFrame open={open} startOver={startOver} />, children: routes }],
  { basename: base },
);

createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </StrictMode>,
);
