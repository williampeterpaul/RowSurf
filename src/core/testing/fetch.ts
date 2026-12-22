import { vi, type Mock } from 'vitest';

export const stubJson = (...bodies: unknown[]): Mock => {
  const fn = vi.fn();

  for (const body of bodies)
    fn.mockResolvedValueOnce(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    );

  vi.stubGlobal('fetch', fn);

  return fn;
};

export const fetchCall = (index = 0) => {
  const [url, init]: [unknown, RequestInit?] =
    vi.mocked(fetch).mock.calls[index];

  return {
    url: new URL(String(url)),
    headers: new Headers(init?.headers),
    init,
    /** Parsed when read, since only a JSON body parses. */
    get body() {
      return init?.body ? JSON.parse(init.body as string) : undefined;
    }
  };
};
