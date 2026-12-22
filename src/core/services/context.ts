import { eq } from 'drizzle-orm';
import { z } from 'zod';

import type { Database } from '@/core/database';
import { values } from '@/core/fields/propagate';
import { publish } from '@/core/realtime';
import { context as contextRecords } from '@/core/records/context';
import type { Scope } from '@/core/scope';
import { context, type default as Context } from '@/shared/entities/context';
import { BadRequest, NotFound } from '@/core/errors';
import { slugify } from '@/shared/format';
import { ref } from '@/shared/schema';
import { omit } from '@/shared/util';

type Entry = Context['metadata'][string];

type Create = Pick<Entry, 'name' | 'value'> & Partial<Pick<Entry, 'avatar'>>;

type Update = { key: string } & Partial<Pick<Entry, 'name' | 'value'>> & {
    avatar?: string | null;
  };

const update = (
  db: Database,
  scope: Scope,
  { key, ...data }: Update
): Context => {
  const entity = contextRecords.find(db, scope);

  if (!entity) throw new NotFound('Context', scope.workspace);

  const origin = entity.metadata[key];
  const {
    name = origin?.name,
    value = origin?.value ?? '',
    avatar = origin?.avatar
  } = data;

  if (!name) throw new BadRequest('Give a new entry a name');

  const result = db
    .update(context)
    .set({
      metadata: {
        ...entity.metadata,
        [key]: { name, value, avatar: avatar ?? undefined }
      }
    })
    .where(eq(context.id, entity.id))
    .returning()
    .get();

  if (value !== origin?.value) values.invalidate(db, scope.workspace, key);

  publish(scope.workspace, 'context');

  return result;
};

const create = (
  db: Database,
  scope: Scope,
  data: Create
): { key: string } & Entry => {
  const name = data.name.trim();
  const slug = slugify(name);
  const entries = contextRecords.get(db, scope);

  let key = slug;
  for (let n = 2; Object.hasOwn(entries, key); n++) key = `${slug}-${n}`;

  const { metadata } = update(db, scope, { ...data, key, name });

  return { key, ...metadata[key] };
};

const remove = (db: Database, key: string, scope: Scope): void => {
  const entity = contextRecords.find(db, scope);

  if (!entity || !Object.hasOwn(entity.metadata, key))
    throw new NotFound('Context entry', key);

  db.update(context)
    .set({ metadata: omit(entity.metadata, key) })
    .where(eq(context.id, entity.id))
    .run();

  values.invalidate(db, scope.workspace, key);
  publish(scope.workspace, 'context');
};

const entry = z.object({
  name: z.string().min(1).max(128).describe('What to call the entry'),
  value: z.string().max(4000).describe('What AI should know, in markdown'),
  avatar: z
    .string()
    .max(2048)
    .optional()
    .describe('A link to an image beside the entry in settings')
});

const schemas = {
  create: entry,
  update: entry.partial().extend({
    key: ref.context,
    avatar: entry.shape.avatar
      .unwrap()
      .nullable()
      .optional()
      .describe(
        'A link to an image beside the entry in settings, or null to remove it'
      )
  })
};

const service = {
  schemas,
  get: contextRecords.get,
  create,
  update,
  remove
};

export default service;
