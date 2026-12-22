import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { IcypeasApi } from '@/core/vendors/icypeas/api';
import type { Value } from '@/shared/entities/cell';

import { tools, type Icypeas } from '@/shared/enrichments/icypeas/schema';

type Values = Record<string, string>;

const calls: Record<
  Icypeas['tool'],
  (api: IcypeasApi, values: Values) => Promise<Value>
> = {
  // Icypeas refuses a search with both.
  phone: async (api, { profileUrl, email }) => {
    const { phones } = await api.phone.search(
      profileUrl ? { profileUrl } : { email }
    );

    return phones.length ? { phone: phones[0] } : null;
  },
  profile_url: async (
    api,
    { firstname, lastname, companyOrDomain, jobTitle }
  ) => {
    const { result } = await api.urlSearch.profile({
      firstname,
      lastname,
      companyOrDomain,
      jobTitle
    });

    return result ? { profile_url: result } : null;
  },
  reverse_email: async (api, { email }) => {
    const { result } = await api.email.reverseLookup(email);

    return result ? { profile_url: result } : null;
  },
  company_url: async (api, { companyOrDomain }) => {
    const { result } = await api.urlSearch.company(companyOrDomain);

    return result ? { company_url: result } : null;
  },
  profile: async (api, { url }) => {
    const { result } = await api.scrape.profile(url);

    return result ? enrichments.response(result) : null;
  },
  company: async (api, { url }) => {
    const { result } = await api.scrape.company(url);

    return result ? enrichments.response(result) : null;
  }
};

/** Finds what the tool looks for, or null when Icypeas finds none. */
const handle: Handler<Icypeas> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new IcypeasApi(keys.integration(db, id, 'Icypeas'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  return { value: await calls[tool](api, values) };
};

export const icypeas = { capacity: IcypeasApi.capacity, handle };
