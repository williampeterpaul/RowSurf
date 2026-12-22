import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { BlitzApi } from '@/core/vendors/blitz/api';
import type { Growth } from '@/core/vendors/blitz/types';
import type { Value } from '@/shared/entities/cell';

import { tools, type Blitz } from '@/shared/enrichments/blitz/schema';

type Values = Record<string, string>;

/** Each month's count under the month, such as 2026-10. */
const growth = ({ months }: Growth): Value =>
  months.length
    ? Object.fromEntries(months.map(({ month, count }) => [month, count]))
    : null;

const calls: Record<
  Blitz['tool'],
  (api: BlitzApi, values: Values) => Promise<Value>
> = {
  profile: async (api, { person_linkedin_url }) => {
    const { email } = await api.enrichment.email({ person_linkedin_url });

    return email ? { email } : null;
  },
  person: async (api, { email }) => {
    const { person } = await api.enrichment.emailToPerson({ email });

    return person ? enrichments.response(person) : null;
  },
  company: async (api, { domain }) => {
    const page = await api.enrichment.domainToLinkedin({ domain });

    return page.company_linkedin_url ? enrichments.response(page) : null;
  },
  employee_growth: async (api, { company_linkedin_url }) =>
    growth(await api.signal.employeeGrowth({ company_linkedin_url })),
  job_posting_growth: async (api, { company_linkedin_url }) =>
    growth(await api.signal.jobPostingGrowth({ company_linkedin_url }))
};

/** Finds what the tool looks for, or null when Blitz finds none. */
const handle: Handler<Blitz> = async (
  db,
  { integration: id, tool },
  content
) => {
  const api = new BlitzApi(keys.integration(db, id, 'Blitz'));
  const values = enrichments.values(tools[tool].inputs, content) as Values;

  return { value: await calls[tool](api, values) };
};

export const blitz = { capacity: BlitzApi.capacity, handle };
