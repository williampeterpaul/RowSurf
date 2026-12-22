import type { Handler } from '@/core/actions';
import { heyreach } from '@/core/actions/heyreach';
import { http } from '@/core/actions/http';
import { hubspot } from '@/core/actions/hubspot';
import { instantly } from '@/core/actions/instantly';
import { lemlist } from '@/core/actions/lemlist';
import { plusvibe } from '@/core/actions/plusvibe';
import type { Format } from '@/shared/actions/http/schema';
import type { Pair } from '@/shared/actions/shared';
import { smartlead } from '@/core/actions/smartlead';
import { webhook } from '@/core/actions/webhook';
import { retryDelay } from '@/core/engine/errors';
import { BadRequest } from '@/core/errors';
import type { Capacity } from '@/core/rates/provider';

import { token } from '@/shared/fields/prompt';
import { tokens } from './shared';
import type { Runner } from './types';

const tokenSingle = new RegExp(`^${token.pattern.source}$`);

const resolveValue = (template: string, values: Record<string, unknown>) => {
  const name = template.trim().match(tokenSingle)?.[1];
  return name ? values[name] ?? null : token.fill(template, values) || null;
};

type Settings = {
  content: Pair[];
  format?: Format;
  body?: string;
  path?: string;
};

const formats: Record<
  Format,
  (settings: Settings, row: Record<string, unknown>) => unknown
> = {
  form: ({ content }, row) =>
    Object.fromEntries(
      content.map(({ key, value }) => [key.trim(), resolveValue(value, row)])
    ),
  json: ({ body = '' }, row) =>
    JSON.parse(body, (_, value) =>
      typeof value === 'string' && value.match(token.pattern)
        ? resolveValue(value, row)
        : value
    )
};

const action = <S extends Settings>(
  { capacity, handle }: { capacity: Capacity; handle: Handler<S> },
  provider?: string
): Runner => ({
  capacity,
  provider,
  // What the request sends for a row: its content, and its path with what it reads filled in.
  render: (field, inputs) => {
    const settings = field.metadata as S;
    const row = tokens(inputs);

    return JSON.stringify({
      field: field.id,
      item: inputs.item,
      content: formats[settings.format ?? 'form'](settings, row),
      // The path goes in the request too, so what it reads keys the response as the content does.
      path: settings.path?.replace(token.pattern, (match, name: string) => {
        const value = row[name];

        // An empty value would call another endpoint, such as /people/ for /people/{{Email}}.
        if (value == null || value === '')
          throw new BadRequest(
            `The path needs ${
              inputs.row.find(({ key }) => key === name)?.label ?? match
            }`
          );

        return encodeURIComponent(http.text(value));
      })
    });
  },
  execute: async (field, payload, db) => {
    const { content, path } = JSON.parse(payload);

    try {
      return await handle(db, { ...field.metadata, path } as S, content);
    } catch (error) {
      if (retryDelay(error) !== undefined) throw error;

      return { error: (error as Error).message || 'Unknown error' };
    }
  }
});

export const actions = {
  action_webhook: action(webhook),
  action_http: action(http, 'HTTP'),
  action_instantly: action(instantly, 'Instantly'),
  action_smartlead: action(smartlead, 'Smartlead'),
  action_heyreach: action(heyreach, 'HeyReach'),
  action_hubspot: action(hubspot, 'HubSpot'),
  action_lemlist: action(lemlist, 'Lemlist'),
  action_plusvibe: action(plusvibe, 'PlusVibe')
};
