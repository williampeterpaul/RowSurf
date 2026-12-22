import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { HarvestApi } from '@/core/vendors/harvest/api';
import type { Posts } from '@/core/vendors/harvest/types';
import type { Value } from '@/shared/entities/cell';

import { tools, type Harvest } from '@/shared/enrichments/harvest/schema';

type Values = Record<string, string>;

const posts = ({ elements }: Posts): Value =>
  elements.length ? enrichments.response({ posts: elements }) : null;

const calls: Record<
  Harvest['tool'],
  (api: HarvestApi, values: Values) => Promise<Value>
> = {
  // The main sections cost fewer credits than the whole profile, and hold its latest jobs.
  profile: async (api, { profile }) => {
    const { element } = await api.linkedin.profile({
      query: profile,
      main: 'true'
    });

    return element ? enrichments.response(element) : null;
  },
  company: async (api, { company }) => {
    const { element } = await api.linkedin.company(company);

    return element ? enrichments.response(element) : null;
  },
  profile_posts: async (api, { profile }) =>
    posts(await api.linkedin.profilePosts(profile)),
  company_posts: async (api, { company }) =>
    posts(await api.linkedin.companyPosts(company))
};

/** Reads what the tool asks for on LinkedIn, or null when HarvestAPI finds none. */
const handle: Handler<Harvest> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new HarvestApi(keys.integration(db, id, 'HarvestAPI'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  return { value: await calls[tool](api, values) };
};

export const harvest = { capacity: HarvestApi.capacity, handle };
