import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { ProspeoApi } from '@/core/vendors/prospeo/api';
import type { Value } from '@/shared/entities/cell';

import { tools, type Prospeo } from '@/shared/enrichments/prospeo/schema';

type Values = Record<string, string>;

const calls: Record<
  Prospeo['tool'],
  (api: ProspeoApi, values: Values) => Promise<Value>
> = {
  email: async (api, values) => {
    const { person } = await api.enrich.person({
      data: values,
      only_verified_email: true
    });

    return { email: person.email?.email ?? null };
  },
  mobile: async (api, values) => {
    const { person } = await api.enrich.person({
      data: values,
      only_verified_mobile: true
    });

    return {
      phone: person.mobile?.mobile ?? null,
      email: person.email?.email ?? null
    };
  },
  company: async (api, values) => {
    const { company } = await api.enrich.company({ data: values });

    return enrichments.response(company);
  }
};

/** Finds what the tool looks for, or null when Prospeo finds none. */
const handle: Handler<Prospeo> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new ProspeoApi(keys.integration(db, id, 'Prospeo'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  try {
    return { value: await calls[tool](api, values) };
  } catch (error) {
    if ((error as Error).message === 'NO_MATCH') return { value: null };

    throw error;
  }
};

export const prospeo = { capacity: ProspeoApi.capacity, handle };
