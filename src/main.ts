import './styles/main.css';
// The sheet styles' faces (themes/styles.ts), every weight they use.
import '@fontsource/oswald/latin-400.css';
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/jost/latin-200.css';
import '@fontsource/jost/latin-300.css';
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/fraunces/latin-300-italic.css';
import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-400-italic.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import '@fontsource/jetbrains-mono/latin-800.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import { parseDisplayYear, startDisplay } from './display/display';
import { LocalStorageAdapter } from './storage/local-storage';
import type { Storage } from './storage/storage';

const params = new URLSearchParams(window.location.search);

if (params.get('mode') === 'display') {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app');
  let storage: Storage | null;
  try {
    storage = new LocalStorageAdapter(window.localStorage, { readOnly: true });
  } catch {
    storage = null; // localStorage blocked: the display shows an empty calendar
  }
  const year = parseDisplayYear(params.get('year'));
  startDisplay(root, storage, year === undefined ? {} : { year });
} else {
  import('./editor-app').catch(() => {
    const app = document.getElementById('app');
    if (app) app.textContent = 'YearWall could not load. Reload the page.';
  });
}
