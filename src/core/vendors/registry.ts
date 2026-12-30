import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { claudeApi } from '@/core/ai/claude/api';
import { geminiApi } from '@/core/ai/gemini/api';
import { openaiApi } from '@/core/ai/openai/api';
import { typesafeApi } from '@/core/ai/typesafe/api';
import { xaiApi } from '@/core/ai/xai/api';
import { keys } from '@/core/keys';
import { mapError } from '@/core/vendors/account';
import { BetterContactApi } from '@/core/vendors/bettercontact/api';
import { BlitzApi } from '@/core/vendors/blitz/api';
import { BounceBanApi } from '@/core/vendors/bounceban/api';
import { BrightDataApi } from '@/core/vendors/brightdata/api';
import { DeeplineApi } from '@/core/vendors/deepline/api';
import { FindymailApi } from '@/core/vendors/findymail/api';
import { FullEnrichApi } from '@/core/vendors/fullenrich/api';
import { HarvestApi } from '@/core/vendors/harvest/api';
import { HeyReachApi } from '@/core/vendors/heyreach/api';
import { HubSpotApi } from '@/core/vendors/hubspot/api';
import { IcypeasApi } from '@/core/vendors/icypeas/api';
import { InstantlyApi } from '@/core/vendors/instantly/api';
import { LeadMagicApi } from '@/core/vendors/leadmagic/api';
import { LemlistApi } from '@/core/vendors/lemlist/api';
import { MillionVerifierApi } from '@/core/vendors/millionverifier/api';
import { NeverBounceApi } from '@/core/vendors/neverbounce/api';
import { PlusVibeApi } from '@/core/vendors/plusvibe/api';
import { ProspeoApi } from '@/core/vendors/prospeo/api';
import { SerperApi } from '@/core/vendors/serper/api';
import { SmartleadApi } from '@/core/vendors/smartlead/api';
import { TregApi } from '@/core/vendors/treg/api';
import {
  integration as table,
  type default as Integration
} from '@/shared/entities/integration';
import { BadRequest, NotFound } from '@/core/errors';

const features = ['campaigns', 'lists'] as const;

type Feature = (typeof features)[number];

const providers: Record<
  string,
  Partial<Record<Feature, (integration: Integration) => Promise<unknown>>>
> = {
  Instantly: {
    campaigns: (integration) => new InstantlyApi(integration).campaigns()
  },
  Smartlead: {
    campaigns: (integration) => new SmartleadApi(integration).campaigns()
  },
  HeyReach: {
    campaigns: (integration) => new HeyReachApi(integration).campaigns()
  },
  HubSpot: {
    lists: (integration) => new HubSpotApi(integration).lists()
  },
  Lemlist: {
    campaigns: (integration) => new LemlistApi(integration).campaigns()
  },
  PlusVibe: {
    campaigns: (integration) => new PlusVibeApi(integration).campaigns()
  }
};

type Catalog = {
  search: (query: string) => Promise<unknown>;
  get: (id: string) => Promise<unknown>;
};

/** The catalog of tools each provider has for an enrichment to run. */
const catalogs: Record<string, (integration: Integration) => Catalog> = {
  Treg: (integration) => new TregApi(integration).catalog,
  Deepline: (integration) => new DeeplineApi(integration).catalog
};

/** How each provider's key or account is checked before it's saved. */
const tests: Record<string, (integration: Integration) => Promise<unknown>> = {
  OpenAI: (integration) => openaiApi.test(integration),
  Claude: (integration) => claudeApi.test(integration),
  xAI: (integration) => xaiApi.test(integration),
  Gemini: (integration) => geminiApi.test(integration),
  TypeSafe: (integration) => typesafeApi.test(integration),
  Instantly: (integration) => new InstantlyApi(integration).test(),
  Smartlead: (integration) => new SmartleadApi(integration).test(),
  HeyReach: (integration) => new HeyReachApi(integration).test(),
  HubSpot: (integration) => new HubSpotApi(integration).test(),
  Lemlist: (integration) => new LemlistApi(integration).test(),
  PlusVibe: (integration) => new PlusVibeApi(integration).test(),
  Findymail: (integration) => new FindymailApi(integration).test(),
  Icypeas: (integration) => new IcypeasApi(integration).test(),
  Blitz: (integration) => new BlitzApi(integration).test(),
  NeverBounce: (integration) => new NeverBounceApi(integration).test(),
  'Bright Data': (integration) => new BrightDataApi(integration).test(),
  Serper: (integration) => new SerperApi(integration).test(),
  HarvestAPI: (integration) => new HarvestApi(integration).test(),
  LeadMagic: (integration) => new LeadMagicApi(integration).test(),
  Prospeo: (integration) => new ProspeoApi(integration).test(),
  FullEnrich: (integration) => new FullEnrichApi(integration).test(),
  BetterContact: (integration) => new BetterContactApi(integration).test(),
  BounceBan: (integration) => new BounceBanApi(integration).test(),
  MillionVerifier: (integration) => new MillionVerifierApi(integration).test(),
  Treg: (integration) => new TregApi(integration).test(),
  Deepline: (integration) => new DeeplineApi(integration).test()
};

const find = (
  db: Database,
  id: Integration['id']
): Pick<Integration, 'name' | 'provider'> => {
  const entity = db
    .select({ name: table.name, provider: table.provider })
    .from(table)
    .where(eq(table.id, id))
    .get();

  if (!entity) throw new NotFound('Integration', id);

  return entity;
};

const query = (
  db: Database,
  id: Integration['id'],
  feature: Feature
): Promise<unknown> => {
  const { name, provider } = find(db, id);
  const handler = providers[provider]?.[feature];

  if (!handler) throw new BadRequest(`${name} has no ${feature}`);

  const integration = keys.integration(db, id, provider);

  return handler(integration).catch(mapError(provider));
};

/** An integration's catalog, its failures named after its provider. */
const catalog = (db: Database, id: Integration['id']): Catalog => {
  const { name, provider } = find(db, id);
  const handler = catalogs[provider];

  if (!handler) throw new BadRequest(`${name} has no tools`);

  const { search, get } = handler(keys.integration(db, id, provider));

  return {
    search: (query) => search(query).catch(mapError(provider)),
    get: (toolId) => get(toolId).catch(mapError(provider))
  };
};

export const registry = { features, providers, tests, query, catalog };
