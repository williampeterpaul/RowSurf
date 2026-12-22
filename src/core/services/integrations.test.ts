import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { config } from '@/core/config';
import { open, type Connection } from '@/core/database';
import { integration as table } from '@/shared/entities/integration';
import { id } from '@/shared/testing/id';
import { InstantlyApi } from '@/core/vendors/instantly/api';
import { registry } from '@/core/vendors/registry';
import { keys } from '@/core/keys';

import service from './integrations';

/** Against a real driver, since the queries are most of what it does. */
let db: Connection;

beforeEach(() => {
  config.secret = 'test-secret';
  db = open(':memory:');
});

afterEach(() => {
  db.$client.close();
});

describe('integrations', () => {
  it('connects an account, keeping its secrets back', () => {
    const entity = service.create(db, {
      provider: 'Instantly',
      name: 'Outbound',
      token: 'secret',
      endpoint: 'https://api.instantly.ai'
    });

    expect(entity).toMatchObject({
      provider: 'Instantly',
      name: 'Outbound'
    });
    expect(entity).not.toHaveProperty('token');
  });

  it('lists the integrations, and finds them by name or provider', () => {
    service.create(db, {
      provider: 'Instantly',
      name: 'Outbound'
    });
    service.create(db, { provider: 'Smartlead', name: 'Warm' });

    const all = service.list(db);
    const matches = service.list(db, { query: 'smart' });

    expect(all.data.map(({ name }) => name)).toEqual(['Outbound', 'Warm']);
    expect(matches.data.map(({ name }) => name)).toEqual(['Warm']);
  });

  it('renames an integration, keeping its secrets back', () => {
    const { id } = service.create(db, {
      provider: 'Instantly',
      name: 'Outbound',
      token: 'secret'
    });

    const entity = service.update(db, { id, name: 'Cold' });

    expect(entity).toMatchObject({ id, name: 'Cold' });
    expect(entity).not.toHaveProperty('token');
  });

  it('clears the saved headers once the base URL moves to another site', () => {
    const { id } = service.create(db, {
      provider: 'HTTP',
      name: 'API',
      endpoint: 'https://api.example.com/v1',
      headers: [{ key: 'X-Key', value: 'secret' }]
    });

    service.update(db, { id, endpoint: 'https://api.example.com/v2' });
    expect(keys.integration(db, id, 'HTTP').headers).toHaveLength(1);

    service.update(db, { id, endpoint: 'https://api.example.org/v2' });
    expect(keys.integration(db, id, 'HTTP').headers).toBeNull();
  });

  it('asks for a key again once its secret is gone', () => {
    const { id } = service.create(db, {
      provider: 'Instantly',
      name: 'Outbound',
      token: 'secret'
    });

    config.secret = 'another-secret';

    expect(() => keys.integration(db, id, 'Instantly')).toThrow(
      'Enter it again in Settings > Integrations'
    );
  });

  it('removes an integration', () => {
    const { id } = service.create(db, {
      provider: 'Instantly',
      name: 'Outbound'
    });

    service.remove(db, id);

    expect(db.select().from(table).all()).toHaveLength(0);
  });

  it('queries the account at its provider for a feature', async () => {
    vi.spyOn(InstantlyApi.prototype, 'campaigns').mockResolvedValueOnce([
      { id: id(3), name: 'Launch' }
    ]);
    const outbound = service.create(db, {
      provider: 'Instantly',
      name: 'Outbound'
    });

    expect(await registry.query(db, outbound.id, 'campaigns')).toEqual([
      { id: id(3), name: 'Launch' }
    ]);
  });

  it('refuses a feature its provider does not have', () => {
    const { id } = service.create(db, {
      provider: 'HubSpot',
      name: 'CRM'
    });

    expect(() => registry.query(db, id, 'campaigns')).toThrow(
      'CRM has no campaigns'
    );
  });
});
