import { useEffect, useState } from 'react';

import type { Update, Updater } from '@/preload';

declare global {
  interface Window {
    update?: Updater;
  }
}

/** The version that's running, and where the updater is with the next. */
export const useUpdate = () => {
  const [update, setUpdate] = useState<Update>({
    version: '',
    status: 'idle',
    error: ''
  });

  useEffect(() => {
    window.update?.get().then(setUpdate);

    return window.update?.on('change', setUpdate);
  }, []);

  return update;
};
