import { z } from 'zod';

import type { Scalar, Value } from '@/shared/entities/cell';
import type Field from '@/shared/entities/field';
import type { Script } from '@/shared/entities/field';
import { heyreach } from '@/shared/actions/heyreach/schema';
import { hubspot } from '@/shared/actions/hubspot/schema';
import { http } from '@/shared/actions/http/schema';
import { instantly } from '@/shared/actions/instantly/schema';
import { lemlist } from '@/shared/actions/lemlist/schema';
import { plusvibe } from '@/shared/actions/plusvibe/schema';
import { smartlead } from '@/shared/actions/smartlead/schema';
import type { Pair } from '@/shared/actions/shared';
import { webhook } from '@/shared/actions/webhook/schema';
import { blitz } from '@/shared/enrichments/blitz/schema';
import { bounceban } from '@/shared/enrichments/bounceban/schema';
import { deepline } from '@/shared/enrichments/deepline/schema';
import { findymail } from '@/shared/enrichments/findymail/schema';
import { harvest } from '@/shared/enrichments/harvest/schema';
import { icypeas } from '@/shared/enrichments/icypeas/schema';
import { leadmagic } from '@/shared/enrichments/leadmagic/schema';
import { millionverifier } from '@/shared/enrichments/millionverifier/schema';
import { neverbounce } from '@/shared/enrichments/neverbounce/schema';
import { prospeo } from '@/shared/enrichments/prospeo/schema';
import { serper } from '@/shared/enrichments/serper/schema';
import { treg } from '@/shared/enrichments/treg/schema';
import { ref } from '@/shared/schema';

import { controls, scalars, type Property } from './controls';
import { model } from './models';
import {
  prompt,
  references as referencesPrompt,
  type References
} from './prompt';

/** What the core needs of a type of column; how the browser shows and edits one is in src/renderer/partials/sections/table/fields/editors. */
export interface Type {
  name: string;
  description: string;
  group: 'Enrichment' | 'Action' | null;
  runnable: boolean;
  editable: boolean;
  controls: Field['control'][];
  /** Its settings. */
  metadata: z.ZodObject;
  /** The inputs its settings read. */
  references: (metadata: Record<string, unknown>) => References;
  compute: {
    field: (
      metadata: Record<string, unknown>,
      source: Pick<Field, 'control' | 'metadata'>
    ) => Partial<Pick<Field, 'name' | 'control' | 'metadata'>> | undefined;
    cell: (field: Pick<Field, 'control' | 'metadata'>, value: Value) => Value;
  } | null;
}

const action = {
  group: 'Action',
  runnable: true,
  editable: false,
  references: ({ format, body, content }) =>
    references.prompt(
      format === 'json' && typeof body === 'string'
        ? body
        : Array.isArray(content)
        ? (content as Pair[]).map(({ value }) => value).join('\n')
        : null
    ),
  compute: null
} satisfies Partial<Type>;

const enrichment = {
  group: 'Enrichment',
  runnable: true,
  editable: false,
  controls: ['json'],
  references: ({ content }) =>
    references.prompt(
      Array.isArray(content)
        ? (content as { value: string }[]).map(({ value }) => value).join('\n')
        : null
    ),
  compute: null
} satisfies Partial<Type>;

const metadataPrompt = z.object({
  prompt: z
    .string({ error: 'A column needs a prompt' })
    .trim()
    .min(1, 'A column needs a prompt')
    .max(4000, 'Use at most 4,000 characters')
});

export const types = {
  decision: {
    name: 'Classify',
    description:
      'Judges each row against metadata.prompt from the row alone. It picks a value and never writes one or searches: as boolean, yes or no; as select, one of metadata.options; as number, an expected fit score from 0 to 100, never a count, amount or date.',
    group: null,
    runnable: true,
    editable: true,
    controls: ['boolean', 'select', 'number'],
    metadata: metadataPrompt,
    references: ({ prompt }) =>
      references.prompt(typeof prompt === 'string' ? prompt : null),
    compute: null
  },
  research: {
    name: 'Research',
    description:
      "Resolves metadata.prompt for each row as its control holds, from the row, or from web searches and pages when the row is not enough. Use it for a fact, figure, date, name or text, or for anything the row doesn't hold. As object, it fills each of metadata.properties at once.",
    group: null,
    runnable: true,
    editable: true,
    controls: [...scalars, 'object'],
    metadata: metadataPrompt,
    references: ({ prompt }) =>
      references.prompt(typeof prompt === 'string' ? prompt : null),
    compute: null
  },
  completion: {
    name: 'Generate',
    description:
      'Resolves metadata.prompt for each row as its control holds, from the row alone, with the AI model in metadata.model. Use it to write, summarize, rewrite, translate or extract; it never searches the web. As object, it fills each of metadata.properties at once.',
    group: null,
    runnable: true,
    editable: true,
    controls: [...scalars, 'object'],
    metadata: metadataPrompt.extend({
      model: model
        .default('gpt-6-luna')
        .describe(
          "The model it calls, with its provider's key in Settings; gpt-6-luna by default. Each provider's are listed from the quickest and cheapest to the most capable"
        )
    }),
    references: ({ prompt }) =>
      references.prompt(typeof prompt === 'string' ? prompt : null),
    compute: null
  },
  formula: {
    name: 'Formula',
    description:
      "Works out each row's value from the row with one JavaScript expression in metadata.script, such as {{field:<id>}} > 200 ? 'Large' : 'Small'. It never calls AI or searches per row.",
    group: null,
    runnable: true,
    editable: true,
    controls: [...scalars],
    metadata: z.object({
      script: prompt.script.describe(
        'What it gives each row: the value of its expression, as its control holds it, or null'
      )
    }),
    references: (metadata) =>
      references.script(metadata.script as Script | undefined),
    compute: null
  },
  property: {
    name: 'Property',
    description:
      "Puts one property of an object or json column in a column of its own, right after it. For an object column, it takes the property's name and type; for json, the name and control given. Object and json columns can't be filtered or sorted, and a prompt or action reads all of one, so use a property column to filter, sort, read or send one property. It never runs.",
    group: null,
    runnable: false,
    editable: true,
    controls: [...scalars],
    metadata: z.object({
      field: ref.column.describe(
        'The object or json column it shows a property of, by its ID from column_list'
      ),
      property: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .describe(
          "The property it shows: its ID in an object column's properties, or its key in a json column's response, such as data.company"
        )
    }),
    references: ({ field }) => ({
      fields: typeof field === 'string' ? [field] : [],
      context: []
    }),
    compute: {
      field: (metadata, source) => {
        const property = (
          (source.metadata.properties ?? []) as Property[]
        ).find(({ id }) => id === metadata.property);

        return source.control === 'json'
          ? {}
          : property && {
              name: property.name,
              control: property.control,
              metadata: {
                field: metadata.field,
                property: property.id,
                ...(property.options && { options: property.options })
              }
            };
      },
      cell: ({ control, metadata }, value) => {
        const entry = (value as Record<string, Scalar> | null)?.[
          metadata.property as string
        ];

        return entry == null
          ? null
          : controls[control].parse(entry, metadata) ?? null;
      }
    }
  },
  enrichment_treg: {
    ...enrichment,
    name: 'Run a Treg tool',
    description:
      "Runs one tool from Treg's catalog for each row it runs on, such as one that finds a work email. It holds up to 100 values of the response as json, each under its key, with nested keys and list positions joined by dots, such as data.0.name.",
    metadata: treg
  },
  enrichment_deepline: {
    ...enrichment,
    name: 'Run a Deepline tool',
    description:
      "Runs one tool from Deepline's catalog for each row it runs on, such as one that finds a work email. It holds up to 100 values of the response as json, each under its key, with nested keys and list positions joined by dots, such as data.0.name.",
    metadata: deepline
  },
  enrichment_findymail: {
    ...enrichment,
    name: 'Find email with Findymail',
    description:
      "Finds a work email with Findymail for each row it runs on, from the person's name and company or their LinkedIn profile. It holds the email as json, under email, and nothing when Findymail finds none.",
    metadata: findymail
  },
  enrichment_millionverifier: {
    ...enrichment,
    name: 'Verify email with MillionVerifier',
    description:
      'Verifies an email address with MillionVerifier for each row it runs on. It holds the result as json, under status: ok, catch_all, unknown, disposable or invalid.',
    metadata: millionverifier
  },
  enrichment_neverbounce: {
    ...enrichment,
    name: 'Verify email with NeverBounce',
    description:
      'Verifies an email address with NeverBounce for each row it runs on. It holds the result as json, under status: valid, catchall, unknown, disposable or invalid.',
    metadata: neverbounce
  },
  enrichment_bounceban: {
    ...enrichment,
    name: 'Verify email with BounceBan',
    description:
      'Verifies an email address with BounceBan for each row it runs on, catch-alls included. It holds the result as json: under status, deliverable, risky, unknown or undeliverable, and under score, how likely it is to be delivered, up to 100.',
    metadata: bounceban
  },
  enrichment_leadmagic: {
    ...enrichment,
    name: 'Enrich with LeadMagic',
    description:
      "Runs one of LeadMagic's tools for each row it runs on, to find a work email, a mobile number, who holds a role or a company's technologies, or to check for a job change. It holds the result as json, such as an email under email, a number under phone or a job change under status, and nothing when LeadMagic finds none.",
    metadata: leadmagic
  },
  enrichment_prospeo: {
    ...enrichment,
    name: 'Enrich with Prospeo',
    description:
      "Runs one of Prospeo's tools for each row it runs on, to find a work email, a mobile number or a company's details, such as its size, funding and technologies. It holds the result as json, such as an email under email or a number under phone, with nested keys joined by dots, such as funding.latest_funding_stage, and nothing when Prospeo finds none.",
    metadata: prospeo
  },
  enrichment_blitz: {
    ...enrichment,
    name: 'Enrich with Blitz',
    description:
      "Runs one of Blitz's tools for each row it runs on, to find a work email, the person behind one or a company's LinkedIn page, or to count a company's employees or job postings by month. It holds the result as json, such as an email under email or a count under its month, such as 2026-10, with nested keys and list positions joined by dots, such as experiences.0.job_title, and nothing when Blitz finds none.",
    metadata: blitz
  },
  enrichment_icypeas: {
    ...enrichment,
    name: 'Enrich with Icypeas',
    description:
      "Runs one of Icypeas's tools for each row it runs on, to find a phone number, a person's LinkedIn profile or a company's LinkedIn page, or to read one. It holds the result as json, such as a number under phone or a profile under profile_url, with nested keys and list positions joined by dots, such as worksFor.0.jobTitle, and nothing when Icypeas finds none.",
    metadata: icypeas
  },
  enrichment_harvest: {
    ...enrichment,
    name: 'Enrich with HarvestAPI',
    description:
      'Reads a person or company on LinkedIn with HarvestAPI for each row it runs on: their main details or their recent posts. It holds the result as json, with nested keys and list positions joined by dots, such as currentPosition.0.companyName or posts.0.content, and nothing when HarvestAPI finds none.',
    metadata: harvest
  },
  enrichment_serper: {
    ...enrichment,
    name: 'Search Google with Serper',
    description:
      'Searches Google with Serper for each row it runs on, for web pages, news or a place. It holds the results as json, with nested keys and list positions joined by dots, such as organic.0.link or news.0.title, or the place that matches best, such as its address under address, and nothing when Google finds none.',
    metadata: serper
  },
  action_webhook: {
    ...action,
    name: 'Send to webhook',
    description:
      'Posts each row it runs on to metadata.endpoint as JSON, a key for each of metadata.content, whatever other columns hold. It holds whether each row was sent.',
    controls: ['boolean'],
    metadata: webhook
  },
  action_http: {
    ...action,
    name: 'Send HTTP request',
    description:
      'Sends each row it runs on to any API. It holds up to 100 values of the JSON response as json, each under its key, with nested keys and list positions joined by dots, such as data.0.name, or under result when the response is not a JSON object.',
    controls: ['json'],
    metadata: http,
    references: (metadata) =>
      references.merge(
        references.prompt(metadata.path as string),
        action.references(metadata)
      )
  },
  action_instantly: {
    ...action,
    name: 'Export to Instantly campaign',
    description:
      'Adds each row it runs on to an Instantly campaign as a lead, whatever other columns hold. It holds whether each row was added. Each lead needs an email from a column that holds one.',
    controls: ['boolean'],
    metadata: instantly
  },
  action_smartlead: {
    ...action,
    name: 'Export to Smartlead campaign',
    description:
      'Adds each row it runs on to a Smartlead campaign as a lead, whatever other columns hold. It holds whether each row was added. Each lead needs an email from a column that holds one.',
    controls: ['boolean'],
    metadata: smartlead
  },
  action_heyreach: {
    ...action,
    name: 'Export to HeyReach campaign',
    description:
      'Adds each row it runs on to a HeyReach campaign as a lead, whatever other columns hold. It holds whether each row was added. Each lead needs a LinkedIn profile URL from a column that holds one; an email is optional.',
    controls: ['boolean'],
    metadata: heyreach
  },
  action_hubspot: {
    ...action,
    name: 'Export to HubSpot',
    description:
      'Creates or updates each row it runs on as a HubSpot contact, matched by email, and can add them to a static list, whatever other columns hold. It holds whether each row was saved. Each contact needs an email from a column that holds one.',
    controls: ['boolean'],
    metadata: hubspot
  },
  action_lemlist: {
    ...action,
    name: 'Export to Lemlist campaign',
    description:
      'Adds each row it runs on to a Lemlist campaign as a lead, whatever other columns hold. It holds whether each row was added. Each lead needs an email or a LinkedIn profile URL from a column that holds one.',
    controls: ['boolean'],
    metadata: lemlist
  },
  action_plusvibe: {
    ...action,
    name: 'Export to PlusVibe campaign',
    description:
      'Adds each row it runs on to a PlusVibe campaign as a lead, whatever other columns hold. It holds whether each row was added. Each lead needs an email from a column that holds one.',
    controls: ['boolean'],
    metadata: plusvibe
  },
  static: {
    name: 'Manual',
    description: 'Filled in by hand, or with cell_update, and never runs.',
    group: null,
    runnable: false,
    editable: true,
    controls: ['text', 'number', 'boolean', 'select'],
    metadata: z.object({}),
    references: () => ({ fields: [], context: [] }),
    compute: null
  }
} satisfies Record<Field['type'], Type>;

export const references = {
  ...referencesPrompt,
  /** The inputs a field's settings read, by its type. */
  setting: (field: Pick<Field, 'type' | 'metadata'>): References =>
    types[field.type].references(field.metadata),
  condition: (field: Pick<Field, 'condition'>): References =>
    references.script(field.condition),
  compute: (field: Pick<Field, 'type' | 'metadata'>): References =>
    types[field.type].compute
      ? references.setting(field)
      : references.prompt(null),
  /** The inputs a field reads: its settings', by its type, and its condition's. */
  field: (field: Pick<Field, 'type' | 'metadata' | 'condition'>): References =>
    references.merge(references.setting(field), references.condition(field))
};
