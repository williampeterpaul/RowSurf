import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { FindymailApi } from '@/core/vendors/findymail/api';
import type { Search } from '@/core/vendors/findymail/types';

import { tools, type Findymail } from '@/shared/enrichments/findymail/schema';

type Values = Record<string, string>;

const calls: Record<
  Findymail['tool'],
  (api: FindymailApi, values: Values) => Promise<Search>
> = {
  name: (api, { name, domain }) => api.search.name({ name, domain }),
  profile: (api, { linkedin_url }) => api.search.profile({ linkedin_url })
};

/** Finds the row's email, or null when Findymail finds none. */
const handle: Handler<Findymail> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new FindymailApi(keys.integration(db, id, 'Findymail'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  const { contact } = await calls[tool](api, values);

  return { value: contact?.email ? { email: contact.email } : null };
};

export const findymail = { capacity: FindymailApi.capacity, handle };
