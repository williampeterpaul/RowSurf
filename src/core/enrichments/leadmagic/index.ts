import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { LeadMagicApi } from '@/core/vendors/leadmagic/api';
import type { Value } from '@/shared/entities/cell';

import { tools, type LeadMagic } from '@/shared/enrichments/leadmagic/schema';

type Values = Record<string, string>;

type Call = (api: LeadMagicApi, values: Values) => Promise<Value>;

const email: Call = async (api, values) => {
  const { email } = await api.people.email(values);

  return email ? { email } : null;
};

const calls: Record<LeadMagic['tool'], Call> = {
  name: email,
  profile: email,
  mobile: async (api, values) => {
    const { mobile_number } = await api.people.mobile(values);

    return mobile_number ? { phone: mobile_number } : null;
  },
  job_change: async (api, { profile_url, company_name, company_domain }) => {
    const response = await api.people.jobChange({
      profile_url,
      company_name,
      company_domain
    });

    return response.status === 'PROFILE_NOT_FOUND'
      ? null
      : enrichments.response(response);
  },
  role: async (api, { job_title, company_name, company_domain }) => {
    const response = await api.people.role({
      job_title,
      company_name,
      company_domain
    });

    return response.name ? enrichments.response(response) : null;
  },
  technologies: async (api, { company_domain }) => {
    const { data } = await api.companies.technographics({ company_domain });

    return data.length
      ? { technologies: data.map(({ name }) => name).join(', ') }
      : null;
  }
};

/** Finds what the tool looks for, or null when LeadMagic finds none. */
const handle: Handler<LeadMagic> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new LeadMagicApi(keys.integration(db, id, 'LeadMagic'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  return { value: await calls[tool](api, values) };
};

export const leadmagic = { capacity: LeadMagicApi.capacity, handle };
