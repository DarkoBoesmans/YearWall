import './styles/main.css';
import { startDisplay } from './display/display';
import { LocalStorageAdapter } from './storage/local-storage';
import type { Storage } from './storage/storage';

const params = new URLSearchParams(window.location.search);

if (params.get('mode') === 'display') {
  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app');
  let storage: Storage | null;
  try {
    storage = new LocalStorageAdapter();
  } catch {
    storage = null; // localStorage blocked: the display shows an empty calendar
  }
  const year = Number(params.get('year'));
  startDisplay(root, storage, Number.isInteger(year) && year >= 1900 && year <= 9999 ? { year } : {});
} else {
  void import('./editor-app');
}
