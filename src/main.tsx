import '@fontsource-variable/ibm-plex-sans/wdth.css';
import '@fontsource/nanum-pen-script/latin-400.css';
import './styles/zduno.css';
import './styles/stamp.css';
import './styles/shell.css';
import './styles/states.css';
import './styles/title-page.css';
import './styles/marks.css';
import './styles/office.css';
import './styles/present.css';
import './styles/print.css';
import { setupListeners } from '@reduxjs/toolkit/query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { App } from './App';
import { applyMode, MODE_KEY, storedMode } from './lib/mode';
import { makeStore } from './store';

// Light or dark before React draws anything (no inline script: the CSP forbids it); another tab
// changing it is followed too.
applyMode(storedMode());
window.addEventListener('storage', (event) => {
  if (event.key === MODE_KEY || event.key === null) applyMode(storedMode());
});

const root = document.getElementById('root');
if (!root) throw new Error('No #root element in index.html');

const store = makeStore();
// Focus and connection events for RTK Query: polls with skipPollingIfUnfocused pause in a
// background tab, and queries re-read themselves on focus and when the connection comes back.
setupListeners(store.dispatch);

createRoot(root).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
