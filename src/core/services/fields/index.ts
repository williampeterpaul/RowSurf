import { and, eq, inArray } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { values as cellValues } from '@/core/fields/propagate';
import { scripts } from '@/core/fields/script';
import { verify } from '@/core/fields/verify';
import { query, type ListOpts as QueryListOpts } from '@/core/query/rows';
import { publish } from '@/core/realtime';
import { cells, type Counts } from '@/core/records/cells';
import { fields } from '@/core/records/fields';
import { rows } from '@/core/records/rows';
import { routes } from '@/core/routes';
import type { Scope } from '@/core/scope';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { BadRequest, Conflict, NotFound } from '@/core/errors';
import { definition, downstream, upstream } from '@/shared/fields/definition';
import { references, types } from '@/shared/fields/types';

import tablesService from '../tables';
import { schemas } from './schemas';

interface ListOpts {
  table: Table['id'];
}

interface CountsOpts extends ListOpts {
  fields: Field['id'][];
  /** Counts only the table's rows these pick out. */
  where?: Omit<QueryListOpts, 'table'>;
}

export type Create = Pick<Field, 'name' | 'type' | 'control'> &
  Partial<Pick<Field, 'metadata' | 'condition'>> & { table: Table['id'] };

type Ensure = { table: Table['id']; headers: string[] };

type Update = Pick<Field, 'id'> &
  Partial<Pick<Field, 'name' | 'control' | 'metadata' | 'condition'>> & {
    move?: number;
  };

export type FieldListed = Field & { auto: boolean };

const list = (db: Database, scope: Scope, opts: ListOpts): FieldListed[] => {
  const entity = db
    .select({ id: tableEntity.id, auto: tableEntity.auto })
    .from(tableEntity)
    .where(
      and(
        eq(tableEntity.id, opts.table),
        eq(tableEntity.workspaceId, scope.workspace)
      )
    )
    .get();

  if (!entity) return [];

  return fields.columns(db, entity.id).map((column) => ({
    ...column,
    auto: entity.auto.includes(column.id)
  }));
};

/** Counts the columns' cells by state over the table's rows. */
const counts = (
  db: Database,
  scope: Scope,
  opts: CountsOpts
): Map<Field['id'], Counts> => {
  const entity = tablesService.get(db, opts.table, scope);

  return cells.counts(
    db,
    entity.id,
    opts.fields,
    query.match(db, scope, entity.id, opts.where)
  );
};

const get = (db: Database, id: Field['id'], scope: Scope): Field => {
  const entity = db
    .select()
    .from(fieldTable)
    .where(
      and(eq(fieldTable.id, id), eq(fieldTable.workspaceId, scope.workspace))
    )
    .get();

  if (!entity) throw new NotFound('Column', id);

  return entity;
};

const move = (
  db: Database,
  entity: Pick<Field, 'id' | 'name' | 'tableId'>,
  index: number
): Field => {
  const order = definition.shift(
    fields.columns(db, entity.tableId),
    entity.id,
    index
  );

  if (!order)
    throw new BadRequest(
      `${entity.name} must stay right of the columns it reads, and left of those reading it`
    );

  for (const column of order)
    db.update(fieldTable)
      .set({ position: column.position })
      .where(eq(fieldTable.id, column.id))
      .run();

  return order.find((column) => column.id === entity.id)!;
};

const create = async (
  db: Database,
  scope: Scope,
  data: Create
): Promise<Field> => {
  const target = tablesService.get(db, data.table, scope);
  const columns = fields.columns(db, target.id);
  const values = {
    name: data.name.trim(),
    type: data.type,
    control: data.control,
    metadata: data.metadata ?? {},
    condition: data.condition ?? null,
    runnable: types[data.type].runnable,
    position: Math.max(-1, ...columns.map(({ position }) => position)) + 1
  };
  const [dependency] = upstream.list(columns, references.compute(values));
  const patch = dependency
    ? types[data.type].compute?.field(values.metadata, dependency)
    : undefined;

  if (dependency && !patch)
    throw new BadRequest(
      `${dependency.name} has nothing for this column to show`
    );

  const column = await scripts.resolve(
    db,
    {
      ...values,
      ...patch,
      ...verify({ ...values, ...patch }, columns)
    },
    null,
    columns
  );

  const entity = db.transaction((tx) => {
    const entities = fields.columns(tx, target.id);
    const match = upstream
      .list(columns, references.field(column))
      .find(
        (entry) =>
          entities.find(({ id }) => id === entry.id)?.version !== entry.version
      );

    if (match)
      throw new Conflict(`${match.name} changed while saving: try again`);

    const row = tx
      .insert(fieldTable)
      .values({
        ...column,
        workspaceId: scope.workspace,
        tableId: target.id
      })
      .returning()
      .get();

    rows.sync(tx, target.id);

    if (!dependency) return row;

    const dependents = downstream.list(
      columns,
      [dependency.id],
      references.compute
    );
    const index = columns.findLastIndex(
      (entry) => entry.id === dependency.id || dependents.includes(entry)
    );

    cellValues.fill(tx, row);

    return move(tx, row, index + 1);
  });

  publish(scope.workspace, 'field');

  return entity;
};

/** The column each of a file's headers fills: the table's of that name, in any case, if it takes typed values, or else a new Manual one. */
const ensure = async (
  db: Database,
  scope: Scope,
  { table, headers }: Ensure
): Promise<Field[]> => {
  if (!headers.some((header) => header.trim()))
    throw new BadRequest('The first line of the file names no columns');

  tablesService.get(db, table, scope);

  const candidates = fields
    .columns(db, table)
    .filter(({ type }) => types[type].editable);
  const columns: Field[] = [];

  for (const [index, header] of headers.entries()) {
    const name = header.trim() || `Column ${index + 1}`;

    columns.push(
      [...candidates, ...columns].find(
        (entry) => entry.name.toLowerCase() === name.toLowerCase()
      ) ??
        (await create(db, scope, {
          table,
          name,
          type: 'static',
          control: 'text'
        }))
    );
  }

  return columns;
};

const update = async (
  db: Database,
  scope: Scope,
  { id, ...data }: Update
): Promise<Field> => {
  const entity = get(db, id, scope);

  if (data.move !== undefined) {
    const result = move(db, entity, data.move);
    publish(scope.workspace, 'field');
    return result;
  }

  const values = {
    ...entity,
    name: data.name?.trim() || entity.name,
    control: data.control ?? entity.control,
    metadata: { ...entity.metadata, ...data.metadata },
    condition: data.condition === undefined ? entity.condition : data.condition
  };

  const columnsTable = fields.columns(db, entity.tableId);
  const [dependency] = upstream.list(columnsTable, references.compute(values));
  const patch = dependency
    ? types[entity.type].compute?.field(values.metadata, dependency)
    : undefined;

  if (dependency && !patch)
    throw new BadRequest(
      `${dependency.name} has nothing for this column to show`
    );

  if (
    (Object.keys(patch ?? {}) as (keyof typeof patch)[]).some(
      (key) => JSON.stringify(values[key]) !== JSON.stringify(entity[key])
    )
  )
    throw new BadRequest(`${entity.name} changes with the column it reads`);

  const column = await scripts.resolve(
    db,
    {
      ...values,
      ...patch,
      ...verify({ ...values, ...patch }, columnsTable)
    },
    entity,
    columnsTable
  );
  const dependents = downstream
    .list(columnsTable, [entity.id], references.compute)
    .map((entry) => ({
      column: entry,
      patch: types[entry.type].compute?.field(entry.metadata, column)
    }));
  const blocker = dependents.find((entry) => !entry.patch);

  if (blocker)
    throw new BadRequest(
      `Delete the ${blocker.column.name} column before removing what it shows`
    );

  const updatesDependent = new Map(
    dependents.map(({ column: entry, patch }) => [
      entry.id,
      { ...entry, ...patch }
    ])
  );
  const columns = columnsTable.map((entry) =>
    entry.id === entity.id ? column : updatesDependent.get(entry.id) ?? entry
  );
  const entities = [
    column,
    ...dependents.flatMap(({ column: entry }) => {
      const target = updatesDependent.get(entry.id)!;

      return JSON.stringify(target) !== JSON.stringify(entry) ? [target] : [];
    }),
    ...(await scripts.rewrite(
      db,
      [entity.id, ...dependents.map((entry) => entry.column.id)],
      columns
    ))
  ];
  const lookup = new Map(columnsTable.map((item) => [item.id, item]));
  const changes = entities.filter(
    (entry) =>
      scripts.serialize(entry) !== scripts.serialize(lookup.get(entry.id)!)
  );

  db.transaction((tx) => {
    const match = downstream
      .list(
        fields.columns(tx, entity.tableId),
        entities.map((entry) => entry.id),
        references.field
      )
      .find((entry) => !lookup.has(entry.id));

    if (match)
      throw new Conflict(`${match.name} was added while saving: try again`);

    for (const entry of entities) {
      const result = tx
        .update(fieldTable)
        .set({
          name: entry.name,
          control: entry.control,
          metadata: entry.metadata,
          condition: entry.condition,
          version: entry.version + 1
        })
        .where(
          and(
            eq(fieldTable.id, entry.id),
            eq(fieldTable.version, entry.version)
          )
        )
        .run();

      if (!result.changes)
        throw new Conflict(`${entry.name} changed while saving: try again`);
    }

    rows.sync(tx, entity.tableId);

    // Written again, a column's values take its new control's type, and what can't is cleared.
    for (const entry of changes) {
      const origin = lookup.get(entry.id)!;

      if (origin.control !== entry.control)
        rows.write(
          tx,
          entry,
          rows.values(tx, origin).map(({ item, value }) => ({
            item,
            value: rows.cast(entry.control, value)
          }))
        );
    }

    for (const entry of changes.filter(({ type }) => types[type].compute))
      cellValues.fill(tx, entry);
  });

  cells.invalidate(
    db,
    changes.filter(({ runnable }) => runnable).map(({ id }) => id)
  );
  publish(scope.workspace, 'field');

  return column;
};

const remove = (db: Database, id: Field['id'], scope: Scope): void => {
  const entity = get(db, id, scope);
  const columns = fields.columns(db, entity.tableId);
  const ids = [id, ...downstream.walk(columns, id, references.setting)];
  const dependents = downstream
    .list(columns, ids, references.condition)
    .filter((entry) => !ids.includes(entry.id));

  if (dependents.length)
    throw new BadRequest(
      `Change the condition of ${dependents
        .map(({ name }) => name)
        .join(', ')} before deleting ${entity.name}`
    );

  routes.detach(db, scope.workspace, ids);
  db.transaction((tx) => {
    tx.delete(fieldTable).where(inArray(fieldTable.id, ids)).run();
    rows.sync(tx, entity.tableId);
  });
  publish(scope.workspace, 'field');
};

const service = {
  schemas,
  list,
  counts,
  get,
  create,
  ensure,
  update,
  remove
};

export default service;
