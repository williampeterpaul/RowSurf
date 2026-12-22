import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { SerperApi } from '@/core/vendors/serper/api';
import type { Query } from '@/core/vendors/serper/types';
import type { Value } from '@/shared/entities/cell';

import { tools, type Serper } from '@/shared/enrichments/serper/schema';

const calls: Record<
  Serper['tool'],
  (api: SerperApi, values: Query) => Promise<Value>
> = {
  search: async (api, values) => {
    const response = await api.search(values);

    return response.organic.length ? enrichments.response(response) : null;
  },
  news: async (api, values) => {
    const response = await api.news(values);

    return response.news.length ? enrichments.response(response) : null;
  },
  places: async (api, values) => {
    const { places } = await api.places(values);

    return places.length ? enrichments.response(places[0]) : null;
  }
};

/** Searches Google for what the tool looks for, or null when it finds none. */
const handle: Handler<Serper> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new SerperApi(keys.integration(db, id, 'Serper'));
  const values = enrichments.values(tools[tool].inputs, content) as Query;

  return { value: await calls[tool](api, values) };
};

export const serper = { capacity: SerperApi.capacity, handle };
