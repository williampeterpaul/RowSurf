import { asc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { cipher } from '@/core/database/lib/cipher';
import { engine } from '@/core/engine';
import { headers } from '@/shared/actions/http/schema';
import { endpoint } from '@/shared/actions/shared';
import {
  integration as table,
  type default as Integration
} from '@/shared/entities/integration';
import { NotFound } from '@/core/errors';
import seed from '@/shared/registries/integrations/integrations.json';
import { page, ref } from '@/shared/schema';
import { filterNullish } from '@/shared/util';

type IntegrationListed = Omit<Integration, 'token' | 'headers'>;

const columns = {
  id: table.id,
  name: table.name,
  provider: table.provider,
  endpoint: table.endpoint,
  limits: table.limits,
  errorMessage: table.errorMessage,
  accessedAt: table.accessedAt,
  createdAt: table.createdAt,
  updatedAt: table.updatedAt
};

interface ListOpts {
  query?: string;
  take?: number;
  skip?: number;
}

type Create = Pick<Integration, 'provider' | 'name'> &
  Partial<Pick<Integration, 'endpoint' | 'token' | 'headers' | 'limits'>>;

type Update = Pick<Integration, 'id'> &
  Partial<
    Pick<Integration, 'name' | 'endpoint' | 'token' | 'headers' | 'limits'>
  >;

const list = (
  db: Database,
  opts: ListOpts = {}
): { data: IntegrationListed[]; count: number } => {
  const pattern = opts.query ? `%${opts.query.toLowerCase()}%` : undefined;
  const condition = pattern
    ? or(
        sql`LOWER(${table.name}) LIKE ${pattern}`,
        sql`LOWER(${table.provider}) LIKE ${pattern}`
      )
    : undefined;
  const query = db
    .select(columns)
    .from(table)
    .where(condition)
    .orderBy(asc(table.createdAt), asc(table.id));

  if (opts.take !== undefined) query.limit(opts.take);
  if (opts.skip) query.offset(opts.skip);

  const data = query.all();
  const count =
    opts.take !== undefined || opts.skip
      ? db
          .select({ count: sql<number>`COUNT(*)` })
          .from(table)
          .where(condition)
          .get()!.count
      : data.length;

  return { data, count };
};

const get = (db: Database, id: Integration['id']): IntegrationListed => {
  const entity = db.select(columns).from(table).where(eq(table.id, id)).get();

  if (!entity) throw new NotFound('Integration', id);

  return entity;
};

const create = (db: Database, data: Create): IntegrationListed =>
  db
    .insert(table)
    .values({
      name: data.name,
      provider: data.provider,
      endpoint: data.endpoint ?? null,
      token: data.token ? cipher.encrypt(data.token) : null,
      headers: data.headers
        ? cipher.encrypt(JSON.stringify(data.headers))
        : null,
      limits: data.limits ??
        seed.find(({ key }) => key === data.provider)?.limits ?? {
          concurrent: 5
        }
    })
    .returning(columns)
    .get();

/** Changes what's given and keeps the rest, but for saved headers when the base URL moves to another site, since they can hold the last one's API key. */
const update = (db: Database, { id, ...data }: Update): IntegrationListed => {
  const entity = get(db, id);
  const isCrossOrigin =
    !!data.endpoint &&
    new URL(data.endpoint).origin !== new URL(entity.endpoint!).origin;
  const values = filterNullish({
    name: data.name,
    endpoint: data.endpoint,
    limits: data.limits,
    token: data.token ? cipher.encrypt(data.token) : undefined,
    headers: data.headers
      ? cipher.encrypt(JSON.stringify(data.headers))
      : undefined
  });

  const row = db
    .update(table)
    .set({
      ...(isCrossOrigin && { headers: null }),
      ...values,
      ...((values.token || values.headers) && { errorMessage: null })
    })
    .where(eq(table.id, id))
    .returning(columns)
    .get()!;

  engine.resize(row.id, row.limits.concurrent);

  return row;
};

const remove = (db: Database, id: Integration['id']): void => {
  const result = db.delete(table).where(eq(table.id, id)).run();

  if (!result.changes) throw new NotFound('Integration', id);
};

const limits = z.object({
  concurrent: z.number().int().min(1).max(500),
  rpm: z.number().int().min(1).max(1_000_000).optional(),
  tpm: z.number().int().min(1).max(100_000_000).optional()
});

const settings = {
  name: z.string().trim().min(1).max(128).describe('What to call it'),
  endpoint: endpoint.optional().describe('The base URL for an HTTP connection'),
  token: z
    .string()
    .trim()
    .max(256)
    .optional()
    .transform((value) => value || undefined)
    .describe('Its API key, kept when blank'),
  headers: headers
    .optional()
    .transform((entries) => (entries?.length ? entries : undefined))
    .describe('The headers it sends with every call, kept when none'),
  limits: limits.optional()
};

const schemas = {
  list: page(10).extend({
    query: z
      .string()
      .max(1024)
      .optional()
      .describe("Text in an integration's name or provider")
  }),
  create: z
    .object({
      provider: z
        .string()
        .refine(
          (provider) => seed.some(({ key }) => key === provider),
          'Not a provider'
        )
        .describe('Who it connects to'),
      ...settings
    })
    .superRefine(({ provider, endpoint }, ctx) => {
      if (provider === 'HTTP' && !endpoint)
        ctx.addIssue({
          code: 'custom',
          message: 'Enter the base URL',
          path: ['endpoint']
        });
    }),
  update: z.object({
    id: ref.integration,
    ...settings,
    name: settings.name.optional()
  })
};

const service = {
  schemas,
  list,
  get,
  create,
  update,
  remove
};

export default service;
