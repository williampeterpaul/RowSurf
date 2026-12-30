import type { Handler } from '@/core/enrichments';
import { blitz } from '@/core/enrichments/blitz';
import { bounceban } from '@/core/enrichments/bounceban';
import { deepline } from '@/core/enrichments/deepline';
import { findymail } from '@/core/enrichments/findymail';
import { harvest } from '@/core/enrichments/harvest';
import { icypeas } from '@/core/enrichments/icypeas';
import { leadmagic } from '@/core/enrichments/leadmagic';
import { millionverifier } from '@/core/enrichments/millionverifier';
import { neverbounce } from '@/core/enrichments/neverbounce';
import { prospeo } from '@/core/enrichments/prospeo';
import { serper } from '@/core/enrichments/serper';
import { treg } from '@/core/enrichments/treg';
import { retryDelay } from '@/core/engine/errors';
import type { Capacity } from '@/core/rates/provider';
import type { Pair } from '@/shared/enrichments/shared';

import { token } from '@/shared/fields/prompt';
import { tokens } from './shared';
import type { Runner } from './types';

const tokenSingle = new RegExp(`^${token.pattern.source}$`);

const resolveValue = (template: string, values: Record<string, unknown>) => {
  const name = template.trim().match(tokenSingle)?.[1];
  return name ? values[name] : token.fill(template, values);
};

const enrichment = <S extends { content: Pair[] }>(
  { capacity, handle }: { capacity: Capacity; handle: Handler<S> },
  provider: string
): Runner => ({
  capacity,
  provider,
  // What the tool is given for a row, and nothing of the row itself, so rows that give the same share one response.
  render: (field, inputs) => {
    const { content } = field.metadata as S;
    const row = tokens(inputs);

    return JSON.stringify(
      Object.fromEntries(
        content.map(({ key, value }) => [key, resolveValue(value, row)])
      )
    );
  },
  execute: async (field, payload, db) => {
    try {
      return await handle(db, field.metadata as S, JSON.parse(payload));
    } catch (error) {
      if (retryDelay(error) !== undefined) throw error;

      return { error: (error as Error).message || 'Unknown error' };
    }
  }
});

export const enrichments = {
  enrichment_treg: enrichment(treg, 'Treg'),
  enrichment_deepline: enrichment(deepline, 'Deepline'),
  enrichment_findymail: enrichment(findymail, 'Findymail'),
  enrichment_millionverifier: enrichment(millionverifier, 'MillionVerifier'),
  enrichment_neverbounce: enrichment(neverbounce, 'NeverBounce'),
  enrichment_bounceban: enrichment(bounceban, 'BounceBan'),
  enrichment_leadmagic: enrichment(leadmagic, 'LeadMagic'),
  enrichment_prospeo: enrichment(prospeo, 'Prospeo'),
  enrichment_blitz: enrichment(blitz, 'Blitz'),
  enrichment_icypeas: enrichment(icypeas, 'Icypeas'),
  enrichment_harvest: enrichment(harvest, 'HarvestAPI'),
  enrichment_serper: enrichment(serper, 'Serper')
};
