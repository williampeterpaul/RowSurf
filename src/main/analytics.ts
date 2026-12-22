import { app, net } from 'electron';

/** PostHog's project token, which is public: all it allows is sending events. */
const token = 'phc_y9BRhTnnHKD7hy7twAKovLsr6RV28vkiemVuHwwQdJhA';

/** Sends an event to PostHog, unless this is an unpackaged run. One that can't be sent, such as offline, is lost. */
const capture = (id: string, event: string, properties: object) => {
  if (!app.isPackaged) return;

  net
    .fetch('https://us.i.posthog.com/i/v0/e/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: token,
        event,
        distinct_id: id,
        properties: {
          ...properties,
          $process_person_profile: false,
          $app_version: app.getVersion(),
          $os: process.platform,
          $os_version: process.getSystemVersion()
        }
      })
    })
    .catch(() => undefined);
};

export const analytics = { capture };
