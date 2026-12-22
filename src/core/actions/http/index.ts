import { flatten, parseJSON, unflatten } from '@/shared/util';
import type { Scalar } from '@/shared/entities/cell';
import type { Handler } from '@/core/actions';
import { BadRequest } from '@/core/errors';
import { keys } from '@/core/keys';
import { Provider, type Capacity } from '@/core/rates/provider';
import { request } from '@/core/request/public';

import { isQuery, type Http } from '@/shared/actions/http/schema';

/** Waits on the API, so a failed request throws rather than passing for sent. */
const capacity: Capacity = {
  name: 'http',
  concurrent: 5,
  limits: []
};

class HttpApi extends Provider {
  readonly capacity = capacity;
}

const api = new HttpApi();

const limit = 64 * 1024;

/** A value as a URL holds it: as text, a list or object as its JSON. */
const text = (value: unknown): string =>
  typeof value === 'object' ? JSON.stringify(value) : String(value);

/** Calls the connection's API: its response, flattened, or null when it's empty. */
const handle: Handler<Http> = async (
  db,
  { integration: id, method, path, format },
  content
) => {
  const integration = keys.integration(db, id, 'HTTP');
  const payload =
    format === 'json' ? content : unflatten(Object.entries(content));
  const base = new URL(integration.endpoint ?? '').href.replace(/\/+$/, '');
  const url = new URL(`${base}/${path.replace(/^\/+/, '')}`);
  const headers = new Headers();
  const usesQuery = isQuery(method);

  if (!url.href.startsWith(`${base}/`))
    throw new BadRequest("The path leaves the connection's base URL");

  if (usesQuery) {
    for (const [key, value] of Object.entries(payload))
      if (value != null && value !== '') url.searchParams.set(key, text(value));
  } else headers.set('content-type', 'application/json');

  for (const { key, value } of integration.headers ?? [])
    headers.set(key, value);

  const body = await api.run(
    {},
    () =>
      request({
        method,
        url: url.toString(),
        headers,
        body: usesQuery ? null : JSON.stringify(payload),
        limit,
        timeout: 30_000
      }),
    { key: integration }
  );

  if (!body?.trim()) return { value: null };

  if (body.length >= limit)
    throw new Error('The endpoint responded with more than 64 KB');

  const data = parseJSON<unknown>(body, body.trim());

  return {
    value: Object.fromEntries(
      flatten(
        data !== null && typeof data === 'object' && !Array.isArray(data)
          ? data
          : { result: data },
        []
      )
        .slice(0, 100)
        .map(([key, value]) => [
          key,
          typeof value === 'string' ? value.slice(0, 2000) : value
        ])
    ) as Record<string, Scalar>
  };
};

export const http = {
  capacity,
  text,
  handle
};
