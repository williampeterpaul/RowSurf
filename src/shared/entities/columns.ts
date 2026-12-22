import { sql } from 'drizzle-orm';
import { customType, text } from 'drizzle-orm/sqlite-core';
import { v7 } from 'uuid';

export const timestamp = (value: Date): string =>
  value.toISOString().slice(0, 19).replace('T', ' ');

export const parseTimestamp = (value: string): Date =>
  new Date(`${value.replace(' ', 'T')}Z`);

export const datetime = customType<{ data: Date; driverData: string }>({
  dataType: () => 'datetime',
  toDriver: timestamp,
  fromDriver: parseTimestamp
});

export const now = () => sql`(datetime('now'))`;

export const id = () =>
  text('id')
    .primaryKey()
    .$defaultFn(() => v7());

export const timestamps = () => ({
  createdAt: datetime('createdAt').notNull().default(now()),
  updatedAt: datetime('updatedAt')
    .notNull()
    .default(now())
    .$onUpdate(() => new Date())
});
