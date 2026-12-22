import { and, eq, sql as drizzleSql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Connection } from '@/core/database';
import type { ListOpts } from '@/core/query/rows';
import { cells } from '@/core/records/cells';
import { rows } from '@/core/records/rows';
import type { Scope } from '@/core/scope';
import { openDb } from '@/core/testing/db';
import { admin } from '@/core/testing/mocks';
import { cell, type Value } from '@/shared/entities/cell';
import { timestamp } from '@/shared/entities/columns';
import {
  field as fieldTable,
  type default as Field
} from '@/shared/entities/field';
import {
  item as itemTable,
  type default as Item
} from '@/shared/entities/item';
import type { Row } from '@/shared/entities/row';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { columns } from '@/shared/registries/filters/columns';
import type { Operator, Rule, Ruleset } from '@/shared/rules/match';

import fieldsService from './fields';
import service from './rows';

let db: Connection;
let table: Table;
let fields: Record<'name' | 'company' | 'headcount' | 'stage', Field>;
let items: Record<'ada' | 'bob' | 'eve' | 'max', Item['id']>;

const day = (n: number) => new Date(Date.UTC(2026, 0, n));

const column = (
  entity: Table,
  name: string,
  control: Field['control'],
  metadata = {}
) => {
  const field = db
    .insert(fieldTable)
    .values({
      name,
      type: 'static',
      control,
      metadata,
      tableId: entity.id,
      workspaceId: entity.workspaceId
    })
    .returning()
    .get();

  rows.sync(db, entity.id);

  return field;
};

const fill = (field: Field, map: Record<Item['id'], Value>) => {
  cells.write(
    db,
    field,
    Object.entries(map).map(([item, value]) => ({ item, value }))
  );
};

/** Another table, holding `entries`. */
const other = (name: string, entries: Item['id'][]) => {
  const entity = db
    .insert(tableEntity)
    .values({ name, workspaceId: 'ws1' })
    .returning()
    .get();

  rows.sync(db, entity.id);
  rows.add(db, 'ws1', entity.id, entries);

  return entity;
};

const date = (entity: Table, item: Item['id'], createdAt: Date) =>
  db.run(
    drizzleSql`UPDATE ${drizzleSql.raw(
      `"${entity.id}"`
    )} SET "createdAt" = ${timestamp(createdAt)} WHERE "item" = ${item}`
  );

const values = (row: Row) =>
  Object.fromEntries(row.cells.map(({ field, value }) => [field, value]));

/** The items of the table's rows, in order. */
const held = (opts: ListOpts) =>
  service.list(db, admin, opts).data.map(({ item }) => item.id);

const names = (opts: Partial<ListOpts> = {}, scope: Scope = admin) =>
  service
    .list(db, scope, { table: table.id, ...opts })
    .data.map((row) => values(row)[fields.name.id]);

const rule = (
  field: Field,
  operator: Operator,
  target?: Rule['target']
): Rule => ({ member: columns.path(field.id), operator, target });

const filter = (rules: Rule[], operator: Ruleset['operator'] = 'and') =>
  names({ rules: { operator, rules } });

// Each set of rules picks out the rows expected.
const agree = (cases: Array<[Rule[], string[]]>) => {
  for (const [rules, expected] of cases)
    expect(filter(rules)).toEqual(expected);
};

beforeEach(() => {
  db = openDb([
    { id: 'ws1', name: 'RowSurf' },
    { id: 'ws2', name: 'Other' }
  ]);

  table = db
    .insert(tableEntity)
    .values({ name: 'Leads', workspaceId: 'ws1' })
    .returning()
    .get();

  fields = {
    name: column(table, 'Name', 'text'),
    company: column(table, 'Company', 'text'),
    headcount: column(table, 'Headcount', 'number'),
    stage: column(table, 'Stage', 'select', { options: ['Warm', 'Cold'] })
  };

  const [ada, bob, eve, max] = db
    .insert(itemTable)
    .values(Array.from({ length: 4 }, () => ({ workspaceId: 'ws1' })))
    .returning()
    .all()
    .map(({ id }) => id);

  items = { ada, bob, eve, max };
  rows.add(db, 'ws1', table.id, [ada, bob, eve, max]);

  for (const [n, item] of [ada, bob, eve, max].entries())
    date(table, item, day(n + 1));

  fill(fields.name, {
    [ada]: 'Ada',
    [bob]: 'Bob',
    [eve]: 'Eve',
    [max]: 'Max'
  });
  fill(fields.company, { [ada]: 'Acme', [bob]: 'BigCo' });
  fill(fields.headcount, { [ada]: 150, [bob]: 1200 });
  fill(fields.stage, { [ada]: 'Warm', [bob]: 'Cold' });
});

afterEach(() => {
  db.$client.close();
});

describe('list', () => {
  it("carries each row's item and its cells in its table's columns", () => {
    const { data } = service.list(db, admin, { table: table.id });

    expect(data.map(({ item }) => item.id)).toEqual([
      items.ada,
      items.bob,
      items.eve,
      items.max
    ]);
    expect(values(data[0])).toEqual({
      [fields.name.id]: 'Ada',
      [fields.company.id]: 'Acme',
      [fields.headcount.id]: 150,
      [fields.stage.id]: 'Warm'
    });
    expect(values(data[3])).toEqual({ [fields.name.id]: 'Max' });
  });

  it('dates each row by when it or one of its cells last changed', () => {
    db.run(
      drizzleSql`UPDATE ${drizzleSql.raw(
        `"${table.id}"`
      )} SET "updatedAt" = ${timestamp(day(1))}`
    );
    db.update(cell)
      .set({ updatedAt: day(1) })
      .where(eq(cell.state, 'done'))
      .run();
    db.update(cell)
      .set({ updatedAt: day(9) })
      .where(
        and(eq(cell.itemId, items.bob), eq(cell.fieldId, fields.company.id))
      )
      .run();

    const { data } = service.list(db, admin, { table: table.id });

    expect(data.map(({ updatedAt }) => updatedAt)).toEqual([
      day(1),
      day(9),
      day(1),
      day(1)
    ]);
  });

  it('sorts by when they reached the table either way, ties by when their item was made', () => {
    const hot = other('Hot', [items.eve]);
    const { ada, bob, eve, max } = items;

    rows.add(db, 'ws1', hot.id, [max, ada]);
    rows.add(db, 'ws1', hot.id, [bob]);

    expect(
      held({ table: hot.id, sort: { by: 'date', order: 'desc' } })
    ).toEqual([bob, max, ada, eve]);
    expect(held({ table: hot.id, sort: { by: 'date', order: 'asc' } })).toEqual(
      [eve, ada, max, bob]
    );
  });

  it('keeps the rows added to the table within the window', () => {
    const hot = other('Hot', [items.ada, items.max]);

    date(hot, items.ada, day(10));
    date(hot, items.max, day(20));

    expect(names({ dateAdded: { from: day(2), to: day(4) } })).toEqual([
      'Bob',
      'Eve'
    ]);
    expect(names({ dateAdded: { from: day(3) } })).toEqual(['Eve', 'Max']);
    expect(names({ dateAdded: { to: day(2) } })).toEqual(['Ada']);
    expect(names({ dateAdded: { from: day(15) } })).toEqual([]);
    expect(held({ table: hot.id, dateAdded: { from: day(15) } })).toEqual([
      items.max
    ]);
  });

  it('sorts by a column either way, text whatever the case and numbers by value, with the empty last', () => {
    cells.write(db, fields.company, [{ item: items.ada, value: 'acme' }]);

    expect(
      names({ sort: { by: columns.path(fields.company.id), order: 'asc' } })
    ).toEqual(['Ada', 'Bob', 'Eve', 'Max']);
    expect(
      names({ sort: { by: columns.path(fields.company.id), order: 'desc' } })
    ).toEqual(['Bob', 'Ada', 'Eve', 'Max']);
    expect(
      names({ sort: { by: columns.path(fields.headcount.id), order: 'asc' } })
    ).toEqual(['Ada', 'Bob', 'Eve', 'Max']);
    expect(
      names({ sort: { by: columns.path(fields.headcount.id), order: 'desc' } })
    ).toEqual(['Bob', 'Ada', 'Eve', 'Max']);
  });

  it('searches the text and select cells of its rows, whatever the case', () => {
    expect(names({ query: 'AD' })).toEqual(['Ada']);
    expect(names({ query: 'bigco' })).toEqual(['Bob']);
    expect(names({ query: 'WARM' })).toEqual(['Ada']);
    expect(names({ query: '"ada" OR "max"' })).toEqual(['Ada', 'Max']);
    expect(names({ query: '1200' })).toEqual([]);
    expect(names({ query: 'zed' })).toEqual([]);
  });

  it('keeps search current as cells and columns change', () => {
    cells.write(db, fields.company, [{ item: items.ada, value: 'Initech' }]);

    expect(names({ query: 'initech' })).toEqual(['Ada']);
    expect(names({ query: 'acme' })).toEqual([]);

    cells.write(db, fields.company, [{ item: items.ada, value: null }]);

    expect(names({ query: 'initech' })).toEqual([]);

    const notes = column(table, 'Notes', 'text');

    fill(notes, { [items.eve]: 'Keeps quokkas' });

    expect(names({ query: 'quokka' })).toEqual(['Eve']);

    fill(notes, { [items.eve]: null });

    expect(names({ query: 'quokka' })).toEqual([]);

    const control = (value: Field['control']) => {
      db.update(fieldTable)
        .set({ control: value })
        .where(eq(fieldTable.id, fields.name.id))
        .run();
      rows.sync(db, table.id);
    };

    control('number');
    cells.write(db, fields.name, [{ item: items.bob, value: 'Robert' }]);

    expect(names({ query: 'robert' })).toEqual([]);

    control('text');

    expect(names({ query: 'robert' })).toEqual(['Robert']);
  });

  it('pages through the rows, counting all of them', () => {
    expect(names({ skip: 1, take: 2 })).toEqual(['Bob', 'Eve']);
    expect(service.list(db, admin, { table: table.id, take: 2 }).count).toBe(4);
  });

  it('counts each row once, sorted by a column and filtered by others', () => {
    const { count } = service.list(db, admin, {
      table: table.id,
      take: 1,
      sort: { by: columns.path(fields.company.id), order: 'asc' },
      rules: {
        operator: 'or',
        rules: [
          rule(fields.stage, 'exact', ['Warm']),
          rule(fields.headcount, 'gt', 1000)
        ]
      }
    });

    expect(count).toBe(2);
  });

  it("lists nothing of another workspace's table", () => {
    const other = { ...admin, workspace: 'ws2' };

    expect(names({}, other)).toEqual([]);
    expect(service.list(db, other, { table: table.id }).count).toBe(0);
  });

  describe('rules', () => {
    it('matches the tables they are in, in any or none of those given', () => {
      const mine = other('Mine', [items.ada]);
      const theirs = other('Theirs', [items.ada, items.bob]);
      const out: Rule = {
        member: 'tables',
        operator: 'not_exact',
        target: [mine.id]
      };

      expect(
        filter([
          { member: 'tables', operator: 'exact', target: [mine.id, theirs.id] }
        ])
      ).toEqual(['Ada', 'Bob']);
      expect(filter([out])).toEqual(['Bob', 'Eve', 'Max']);
      expect(filter([{ member: 'tables', operator: 'empty' }])).toEqual([
        'Eve',
        'Max'
      ]);
      expect(filter([{ member: 'tables', operator: 'not_empty' }])).toEqual([
        'Ada',
        'Bob'
      ]);
      expect(
        held({ table: theirs.id, rules: { operator: 'and', rules: [out] } })
      ).toEqual([items.bob]);
      expect(
        filter([
          { member: 'tables', operator: 'exact', target: [theirs.id] },
          out
        ])
      ).toEqual(['Bob']);
    });

    it('matches a whole value of a text or select column, whatever the case', () => {
      expect(filter([rule(fields.stage, 'exact', ['warm'])])).toEqual(['Ada']);
      expect(filter([rule(fields.stage, 'exact', ['Warm', 'Cold'])])).toEqual([
        'Ada',
        'Bob'
      ]);
      expect(filter([rule(fields.company, 'exact', ['ACME'])])).toEqual([
        'Ada'
      ]);
      expect(filter([rule(fields.company, 'exact', ['Ac'])])).toEqual([]);
    });

    it('bounds a number column either side, or both', () => {
      expect(
        filter([
          rule(fields.headcount, 'gte', 51),
          rule(fields.headcount, 'lte', 200)
        ])
      ).toEqual(['Ada']);
      expect(filter([rule(fields.headcount, 'lt', 11)])).toEqual([]);
      expect(filter([rule(fields.headcount, 'gt', 1000)])).toEqual(['Bob']);
    });

    it('compares the numbers imported into a text column once the column holds numbers', async () => {
      const employees = await fieldsService.create(db, admin, {
        table: table.id,
        name: 'Employees',
        type: 'static',
        control: 'text',
        metadata: {},
        condition: null
      });

      service.create(db, admin, {
        id: table.id,
        rows: [
          { [fields.name.id]: 'Zoe', [employees.id]: '9' },
          { [fields.name.id]: 'Yan', [employees.id]: '1,250' },
          { [fields.name.id]: 'Xia', [employees.id]: '43' },
          { [fields.name.id]: 'Wes', [employees.id]: 'n/a' }
        ]
      });
      agree([[[rule(employees, 'gt', 40)], ['Xia']]]);

      await fieldsService.update(db, admin, {
        id: employees.id,
        control: 'number'
      });

      expect(
        service
          .list(db, admin, {
            table: table.id,
            rules: { operator: 'and', rules: [rule(employees, 'not_empty')] }
          })
          .data.map((row) => values(row)[employees.id])
      ).toEqual([9, 1250, 43]);
      agree([
        [[rule(employees, 'gt', 40)], ['Yan', 'Xia']],
        [[rule(employees, 'lt', 10)], ['Zoe']],
        [[rule(employees, 'exact', ['9', '43'])], ['Zoe', 'Xia']],
        [
          [rule(employees, 'not_exact', ['43'])],
          ['Ada', 'Bob', 'Eve', 'Max', 'Zoe', 'Yan', 'Wes']
        ],
        [
          [rule(employees, 'gte', 9), rule(employees, 'lte', 43)],
          ['Zoe', 'Xia']
        ],
        [[rule(employees, 'empty')], ['Ada', 'Bob', 'Eve', 'Max', 'Wes']]
      ]);
    });

    it('matches part of a text column, whatever the case', () => {
      expect(filter([rule(fields.company, 'contains', ['CM'])])).toEqual([
        'Ada'
      ]);
      expect(filter([rule(fields.company, 'starts', ['big'])])).toEqual([
        'Bob'
      ]);
      expect(filter([rule(fields.company, 'ends', ['CO'])])).toEqual(['Bob']);
    });

    it('finds text in a column, or its absence, counting no value as none of it', () => {
      expect(filter([rule(fields.name, 'contains', ['A'])])).toEqual([
        'Ada',
        'Max'
      ]);
      expect(filter([rule(fields.name, 'not_contains', ['a'])])).toEqual([
        'Bob',
        'Eve'
      ]);
      expect(
        filter([rule(fields.company, 'contains', ['acme', 'big'])])
      ).toEqual(['Ada', 'Bob']);
      expect(filter([rule(fields.company, 'not_contains', ['acme'])])).toEqual([
        'Bob',
        'Eve',
        'Max'
      ]);
      expect(
        filter([
          rule(fields.company, 'contains', ['co']),
          rule(fields.company, 'not_contains', ['big'])
        ])
      ).toEqual([]);
    });

    it('tells a value from none, and keeps whoever has none when told what it is not', () => {
      expect(filter([rule(fields.company, 'not_empty')])).toEqual([
        'Ada',
        'Bob'
      ]);
      expect(filter([rule(fields.headcount, 'empty')])).toEqual(['Eve', 'Max']);
      expect(filter([rule(fields.stage, 'not_exact', ['Warm'])])).toEqual([
        'Bob',
        'Eve',
        'Max'
      ]);
    });

    it('matches any of the rules it is given under or', () => {
      expect(
        filter(
          [
            rule(fields.stage, 'exact', ['Warm']),
            rule(fields.headcount, 'gt', 1000)
          ],
          'or'
        )
      ).toEqual(['Ada', 'Bob']);
    });

    it('requires every rule given to match, and ignores a member not in the column map or a column of another table', () => {
      const other = db
        .insert(tableEntity)
        .values({ name: 'Other', workspaceId: 'ws1' })
        .returning()
        .get();
      const score = column(other, 'Score', 'number');

      expect(
        filter([
          rule(fields.stage, 'exact', ['Warm']),
          rule(fields.headcount, 'gt', 1000)
        ])
      ).toEqual([]);
      expect(
        filter([{ member: 'secret', operator: 'exact', target: 'x' }])
      ).toEqual(['Ada', 'Bob', 'Eve', 'Max']);
      expect(filter([rule(score, 'gt', 1)])).toEqual([
        'Ada',
        'Bob',
        'Eve',
        'Max'
      ]);
    });
  });
});
