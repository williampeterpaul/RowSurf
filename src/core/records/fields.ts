import { asc, eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { field, type default as Field } from '@/shared/entities/field';
import type Table from '@/shared/entities/table';

/** The table's fields, left to right. */
const columns = (db: Database, table: Table['id']): Field[] =>
  db
    .select()
    .from(field)
    .where(eq(field.tableId, table))
    .orderBy(asc(field.position), asc(field.id))
    .all();

export const fields = { columns };
