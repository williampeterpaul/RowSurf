import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/core/keys', () => ({
  keys: {
    integration: vi.fn(() => ({
      id: 3,
      token: 'key',
      limits: { concurrent: 5 }
    }))
  }
}));

import { harvest } from '.';
import type { Harvest } from '@/shared/enrichments/harvest/schema';

const respond = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          headers: { 'content-type': 'application/json' }
        })
    )
  );

const handle = (tool: Harvest['tool'], content: Record<string, unknown>) =>
  harvest.handle(
    null as never,
    { integration: 'i3', tool, content: [] },
    content
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

const url = () => String(vi.mocked(fetch).mock.calls[0][0]);

describe('HarvestAPI', () => {
  it('reads the main sections of a profile', async () => {
    respond({
      element: {
        id: 'ACoAAA',
        firstName: 'Ada',
        topSkills: ['Maths', 'Engines'],
        currentPosition: [{ position: 'CTO', companyName: 'Acme' }]
      },
      status: 200
    });

    expect(await handle('profile', { profile: 'ada' })).toEqual({
      value: {
        firstName: 'Ada',
        topSkills: 'Maths, Engines',
        'currentPosition.0.position': 'CTO',
        'currentPosition.0.companyName': 'Acme'
      }
    });
    expect(url()).toBe(
      'https://api.harvestapi.io/linkedin/profile?query=ada&main=true'
    );
  });

  it('reads a company', async () => {
    respond({
      element: { name: 'Acme', employeeCount: 40, foundedOn: { year: 2011 } }
    });

    expect(await handle('company', { company: 'acme' })).toEqual({
      value: { name: 'Acme', employeeCount: 40, 'foundedOn.year': 2011 }
    });
    expect(url()).toBe('https://api.harvestapi.io/linkedin/company?query=acme');
  });

  it.each([
    ['profile_posts', { profile: 'ada' }, 'profile-posts?profile=ada'],
    ['company_posts', { company: 'acme' }, 'company-posts?company=acme']
  ] as const)('reads %s', async (tool, content, path) => {
    respond({
      elements: [{ id: '1', content: 'Hello', engagement: { likes: 9 } }]
    });

    expect(await handle(tool, content)).toEqual({
      value: { 'posts.0.content': 'Hello', 'posts.0.engagement.likes': 9 }
    });
    expect(url()).toBe(`https://api.harvestapi.io/linkedin/${path}`);
  });

  it('holds nothing when it finds none, and fails on an error in a 200', async () => {
    respond({ element: null });

    expect(await handle('profile', { profile: 'ada' })).toEqual({
      value: null
    });

    respond({ error: 'Not accessible' });

    await expect(handle('profile', { profile: 'ada' })).rejects.toThrow(
      'Not accessible'
    );
  });
});
