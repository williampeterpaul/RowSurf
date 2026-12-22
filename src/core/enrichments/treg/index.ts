import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import type { Params } from '@/core/request';
import { TregApi } from '@/core/vendors/treg/api';
import { unflatten } from '@/shared/util';

import type { Treg } from '@/shared/enrichments/treg/schema';

/** Calls a tool for the row: its response, or a routed tool's output without the provider's response beside it. */
const handle: Handler<Treg> = async (
  db,
  { integration: id, tool: toolId },
  content
) => {
  const api = new TregApi(keys.integration(db, id, 'Treg'));
  const tool = await api.catalog.get(toolId);

  const params = enrichments.values(tool.params, content) as Params;
  const values = unflatten(
    Object.entries(enrichments.values(tool.body, content))
  );
  const body = tool.isList ? [values] : values;

  const response = await api.call(toolId, {
    method: tool.method,
    params,
    body: tool.body.length ? body : undefined
  });

  return {
    value: enrichments.response(
      tool.routed ? (response as { output: unknown }).output : response
    )
  };
};

export const treg = { capacity: TregApi.capacity, handle };
