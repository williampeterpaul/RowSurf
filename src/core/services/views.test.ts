import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Connection } from '@/core/database';
import { Unprocessable } from '@/core/errors';
import { openDb } from '@/core/testing/db';
import { table as tableEntity } from '@/shared/entities/table';
import { view as viewTable } from '@/shared/entities/view';

import routes from './routes';
import service from './views';

let db: Connection;

const scope = { workspace: 'w1' };
const scopeOther = { workspace: 'w2' };

const filters = { query: 'agency', sort: 'date-desc' };
const summary = ['Country: United Kingdom', 'Seniority: Founder +1'];

const setup = () => {
  const [agencies, saas, other] = db
    .insert(tableEntity)
    .values([
      { name: 'Agencies', workspaceId: 'w1' },
      { name: 'SaaS', workspaceId: 'w1' },
      { name: 'Other', workspaceId: 'w2' }
    ])
    .returning()
    .all();

  return { agencies, saas, other };
};

beforeEach(() => {
  db = openDb([
    { id: 'w1', name: 'RowSurf' },
    { id: 'w2', name: 'Other' }
  ]);
});

afterEach(() => {
  db.$client.close();
});

describe('views', () => {
  it("lists a table's views, and none to another workspace", () => {
    const { agencies, saas } = setup();

    service.create(db, scope, {
      table: agencies.id,
      name: 'Recent',
      filters
    });
    service.create(db, scope, { table: saas.id, name: 'Elsewhere' });

    const data = service.list(db, scope, { table: agencies.id });

    expect(data).toMatchObject([{ name: 'Recent', filters }]);
    expect(service.list(db, scopeOther, { table: agencies.id })).toHaveLength(
      0
    );
  });

  it('is named after its filters when given no name, or All rows without any', () => {
    const { agencies } = setup();

    const entity = service.create(db, scope, {
      table: agencies.id,
      filters,
      summary
    });
    const all = service.create(db, scope, { table: agencies.id });

    expect(entity.name).toBe('Country: United Kingdom · Seniority: Founder +1');
    expect(all.name).toBe('All rows');
  });

  it("refuses another workspace's table", () => {
    const { other } = setup();

    expect(() =>
      service.create(db, scope, { table: other.id, name: 'Theirs' })
    ).toThrow('Table');
  });

  it('replaces its filters whole', () => {
    const { agencies } = setup();
    const entity = service.create(db, scope, {
      table: agencies.id,
      name: 'Recent',
      filters
    });

    service.update(db, scope, {
      id: entity.id,
      filters: { query: 'founder' }
    });

    expect(service.get(db, entity.id, scope).filters).toEqual({
      query: 'founder'
    });
  });

  it("moves among its table's views", () => {
    const { agencies } = setup();

    service.create(db, scope, { table: agencies.id, name: 'One' });
    service.create(db, scope, { table: agencies.id, name: 'Two' });
    const three = service.create(db, scope, {
      table: agencies.id,
      name: 'Three'
    });

    service.update(db, scope, { id: three.id, move: 0 });

    const data = service.list(db, scope, { table: agencies.id });

    expect(data.map(({ name }) => name)).toEqual(['Three', 'One', 'Two']);
  });
});

describe('routes', () => {
  it('lists the tables it pushes into', () => {
    const { agencies, saas } = setup();
    const founders = db
      .insert(tableEntity)
      .values({ name: 'Founders', workspaceId: 'w1' })
      .returning()
      .get();
    const entity = service.create(db, scope, {
      table: agencies.id,
      name: 'Out'
    });

    routes.create(db, scope, { id: entity.id, destination: saas.id });
    routes.create(db, scope, { id: entity.id, destination: founders.id });

    const { destinations } = service.get(db, entity.id, scope);

    expect(destinations.map(({ name }) => name).sort()).toEqual([
      'Founders',
      'SaaS'
    ]);
  });

  it('lists with its own views those of other tables that push into it, with all their destinations', () => {
    const { agencies, saas } = setup();
    const founders = db
      .insert(tableEntity)
      .values({ name: 'Founders', workspaceId: 'w1' })
      .returning()
      .get();

    service.create(db, scope, { table: agencies.id, name: 'Recent' });
    const entity = service.create(db, scope, {
      table: saas.id,
      name: 'To agencies'
    });
    service.create(db, scope, { table: saas.id, name: 'Elsewhere' });
    routes.create(db, scope, { id: entity.id, destination: agencies.id });
    routes.create(db, scope, { id: entity.id, destination: founders.id });

    const data = service.list(db, scope, { table: agencies.id });

    expect(data.map(({ name }) => name).sort()).toEqual([
      'Recent',
      'To agencies'
    ]);
    expect(
      data
        .find(({ id }) => id === entity.id)!
        .destinations.map(({ name }) => name)
        .sort()
    ).toEqual(['Agencies', 'Founders']);
  });

  it('refuses filters it cannot read, saying which', () => {
    const { agencies } = setup();

    expect(() =>
      service.create(db, scope, {
        table: agencies.id,
        name: 'Out',
        filters: { rules: 'country=GB' }
      })
    ).toThrow(Unprocessable);
    expect(() =>
      service.create(db, scope, {
        table: agencies.id,
        name: 'Out',
        filters: { sort: 'name-asc' }
      })
    ).toThrow('sort.by: Sort by date, or by a column member from filter_list');
  });

  it('applies its filters afresh when who they match changes, and not for a rename or a new sort', () => {
    const { agencies } = setup();
    const entity = service.create(db, scope, {
      table: agencies.id,
      name: 'Out'
    });
    const old = new Date('2000-01-01');

    db.update(viewTable)
      .set({ filterAt: old })
      .where(eq(viewTable.id, entity.id))
      .run();
    service.update(db, scope, { id: entity.id, name: 'Renamed' });
    service.update(db, scope, {
      id: entity.id,
      filters: { sort: 'date-asc' }
    });

    expect(service.get(db, entity.id, scope).filterAt).toEqual(old);

    service.update(db, scope, { id: entity.id, filters });

    expect(
      service.get(db, entity.id, scope).filterAt.getTime()
    ).toBeGreaterThan(old.getTime());
  });
});
