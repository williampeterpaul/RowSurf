import type { Analytics } from '@/preload';

declare global {
  interface Window {
    analytics?: Analytics;
  }
}

const key = 'analytics';
const hour = 60 * 60 * 1000;

/** The random ID that events are sent under, or nothing once they're turned off. */
const get = () => localStorage.getItem(key);

/** Turning events off drops the ID, so turning them on again makes a new one. */
const set = (enabled: boolean) =>
  localStorage.setItem(key, enabled ? crypto.randomUUID() : '');

const capture = (event: string, properties = {}) => {
  const id = get();

  if (id) window.analytics?.capture(id, event, properties);
};

/** Events are on until they're turned off. */
const start = () => {
  let activeAt = Date.now();

  // An app left open for days counts as used on the days it's used.
  const onActive = () => {
    if (Date.now() - activeAt < hour) return;

    activeAt = Date.now();
    capture('app_active');
  };

  if (get() === null) set(true);

  capture('app_opened');
  window.addEventListener('pointerdown', onActive, true);
  window.addEventListener('keydown', onActive, true);
};

/** What the app is used for, without anything from the user's tables. */
export const analytics = { get, set, capture, start };
