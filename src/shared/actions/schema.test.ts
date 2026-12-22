import { describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { id } from '@/shared/testing/id';

import { heyreach, preset as heyreachPreset } from './heyreach/schema';
import { form, headers } from './http/schema';
import { hubspot, preset as hubspotPreset } from './hubspot/schema';
import { instantly, preset as instantlyPreset } from './instantly/schema';
import { lemlist, preset as lemlistPreset } from './lemlist/schema';
import { plusvibe, preset as plusvibePreset } from './plusvibe/schema';
import { smartlead, preset as smartleadPreset } from './smartlead/schema';

const fieldsFrom = (
  preset: readonly { key: string }[],
  values: Record<string, string> = {}
) => preset.map(({ key }) => ({ key, value: values[key] ?? '' }));

const issues = (result: z.ZodSafeParseResult<unknown>) =>
  result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map(({ path, message }) => [
          path.join('.'),
          message
        ])
      );

describe('instantly', () => {
  const payload = (content: { key: string; value: string }[]) => ({
    integration: id(3),
    campaign: '0199a1b2-7c3d-7e4f-8a5b-6c7d8e9f0a1b',
    content
  });

  it('takes its lead fields first, then custom variables', () => {
    expect(
      issues(
        instantly.safeParse(
          payload([
            ...fieldsFrom(instantlyPreset, { email: `{{field:${id(1)}}}` }),
            { key: 'fit', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({});
  });

  it('needs a column for the email', () => {
    expect(
      issues(instantly.safeParse(payload(fieldsFrom(instantlyPreset))))
    ).toEqual({
      'content.0.value': 'Select a column for the email address'
    });
  });

  it('flags a key that is blank or used twice, rather than dropping it', () => {
    expect(
      issues(
        instantly.safeParse(
          payload([
            ...fieldsFrom(instantlyPreset, { email: `{{field:${id(1)}}}` }),
            { key: '', value: `{{field:${id(2)}}}` },
            { key: 'email', value: `{{field:${id(3)}}}` },
            { key: 'note', value: `{{field:${id(4)}}}` },
            { key: ' note ', value: `{{field:${id(5)}}}` }
          ])
        )
      )
    ).toEqual({
      'content.6.key': 'Name every key',
      'content.7.key': 'Already used',
      'content.9.key': 'Already used'
    });
  });
});

describe('smartlead', () => {
  const payload = (
    content: { key: string; value: string }[],
    campaign = '2710262'
  ) => ({ integration: id(3), campaign, content });

  it('takes its lead fields, then custom fields, for a numbered campaign', () => {
    expect(
      issues(
        smartlead.safeParse(
          payload([
            ...fieldsFrom(smartleadPreset, { email: `{{field:${id(1)}}}` }),
            { key: 'fit', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({});
  });

  it('needs a column for the email and a campaign Smartlead numbered', () => {
    expect(
      issues(smartlead.safeParse(payload(fieldsFrom(smartleadPreset), 'abc')))
    ).toEqual({
      campaign: 'Select a campaign',
      'content.0.value': 'Select a column for the email address'
    });
  });

  it('takes no more custom fields than Smartlead keeps', () => {
    const custom = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        key: `c${i}`,
        value: `{{field:${id(1)}}}`
      }));

    expect(
      issues(
        smartlead.safeParse(
          payload([
            ...fieldsFrom(smartleadPreset, { email: `{{field:${id(1)}}}` }),
            ...custom(200)
          ])
        )
      )
    ).toEqual({});
    expect(
      issues(
        smartlead.safeParse(
          payload([
            ...fieldsFrom(smartleadPreset, { email: `{{field:${id(1)}}}` }),
            ...custom(201)
          ])
        )
      )
    ).toEqual({ content: 'Smartlead takes up to 200 custom fields' });
  });
});

describe('heyreach', () => {
  const payload = (
    content: { key: string; value: string }[],
    campaign = '274079'
  ) => ({ integration: id(3), campaign, content });

  it('takes its lead fields, then custom fields, for a numbered campaign', () => {
    expect(
      issues(
        heyreach.safeParse(
          payload([
            ...fieldsFrom(heyreachPreset, { profileUrl: `{{field:${id(1)}}}` }),
            { key: 'ice_breaker_1', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({});
  });

  it('needs a column for the LinkedIn profile and a campaign HeyReach numbered', () => {
    expect(
      issues(heyreach.safeParse(payload(fieldsFrom(heyreachPreset), 'abc')))
    ).toEqual({
      campaign: 'Select a campaign',
      'content.0.value': 'Select a column for the LinkedIn profile'
    });
  });

  it('names custom fields only as HeyReach takes them', () => {
    expect(
      issues(
        heyreach.safeParse(
          payload([
            ...fieldsFrom(heyreachPreset, { profileUrl: `{{field:${id(1)}}}` }),
            { key: 'ice-breaker', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({
      [`content.${heyreachPreset.length}.key`]:
        'Use only letters, numbers and underscores'
    });
    expect(
      issues(
        heyreach.safeParse(
          payload([
            { key: 'profileUrl', value: `{{field:${id(1)}}}` },
            { key: 'ice-breaker', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({ 'content.1.key': 'Use only letters, numbers and underscores' });
  });
});

describe('hubspot', () => {
  const payload = (
    content: { key: string; value: string }[],
    list?: string | null
  ) => ({ integration: id(3), list, content });

  it('takes its properties, then any other, with or without a list', () => {
    const content = [
      ...fieldsFrom(hubspotPreset, { email: `{{field:${id(1)}}}` }),
      { key: 'hs_lead_status', value: 'NEW' }
    ];

    expect(issues(hubspot.safeParse(payload(content)))).toEqual({});
    expect(issues(hubspot.safeParse(payload(content, '123')))).toEqual({});
    expect(issues(hubspot.safeParse(payload(content, null)))).toEqual({});
  });

  it('needs a column for the email and a list HubSpot numbered', () => {
    expect(
      issues(hubspot.safeParse(payload(fieldsFrom(hubspotPreset), 'abc')))
    ).toEqual({
      list: 'Select a list',
      'content.0.value': 'Select a column for the email address'
    });
  });
});

describe('lemlist', () => {
  const payload = (
    content: { key: string; value: string }[],
    campaign = 'cam_1'
  ) => ({ integration: id(3), campaign, content });

  it('takes an email or a LinkedIn profile, then custom variables', () => {
    const custom = { key: 'fit', value: `{{field:${id(2)}}}` };

    expect(
      issues(
        lemlist.safeParse(
          payload([
            ...fieldsFrom(lemlistPreset, { email: `{{field:${id(1)}}}` }),
            custom
          ])
        )
      )
    ).toEqual({});
    expect(
      issues(
        lemlist.safeParse(
          payload([
            ...fieldsFrom(lemlistPreset, { linkedinUrl: `{{field:${id(1)}}}` }),
            custom
          ])
        )
      )
    ).toEqual({});
  });

  it('needs a column for the email or the LinkedIn profile, and a campaign by its ID', () => {
    expect(
      issues(
        lemlist.safeParse(payload(fieldsFrom(lemlistPreset), '../team?x='))
      )
    ).toEqual({
      campaign: 'Select a campaign',
      'content.0.value': 'Select a column for the email or the LinkedIn profile'
    });
  });
});

describe('plusvibe', () => {
  const payload = (
    content: { key: string; value: string }[],
    campaign: unknown = { id: 'c1', workspace: 'w1' }
  ) => ({ integration: id(3), campaign, content });

  it('takes its lead fields, then custom variables, for a campaign in a workspace', () => {
    expect(
      issues(
        plusvibe.safeParse(
          payload([
            ...fieldsFrom(plusvibePreset, { email: `{{field:${id(1)}}}` }),
            { key: 'fit', value: `{{field:${id(2)}}}` }
          ])
        )
      )
    ).toEqual({});
  });

  it('needs a column for the email and a campaign with its workspace', () => {
    expect(
      issues(
        plusvibe.safeParse(payload(fieldsFrom(plusvibePreset), { id: 'c1' }))
      )
    ).toEqual({
      'campaign.workspace': 'Select a campaign',
      'content.0.value': 'Select a column for the email address'
    });
  });
});

describe('headers', () => {
  it('flags each header it cannot send, on its own row', () => {
    const errors = (...names: string[]) =>
      headers
        .safeParse(names.map((key) => ({ key, value: 'x' })))
        .error?.issues.map(({ path, message }) => [path.join('.'), message]);

    expect(
      errors('Authorization', ' ', 'Bad Name', 'host', 'X-Team', 'X-Team ')
    ).toEqual([
      ['1.key', 'Name every header'],
      ['2.key', 'Not a header name'],
      ['3.key', 'Set for you'],
      ['5.key', 'Already used']
    ]);
  });

  it('trims header names and values', () => {
    expect(
      headers.safeParse([{ key: ' X-Team ', value: ' growth ' }]).data
    ).toEqual([{ key: 'X-Team', value: 'growth' }]);
  });
});

describe('form', () => {
  it('turns a JSON object of text into pairs, nested keys joined by dots, and nothing else', () => {
    expect(
      form.safeParse({
        email: `{{field:${id(1)}}}`,
        custom: { webhookUrl: `{{field:${id(2)}}}` }
      }).data
    ).toEqual([
      { key: 'email', value: `{{field:${id(1)}}}` },
      { key: 'custom.webhookUrl', value: `{{field:${id(2)}}}` }
    ]);
    expect(form.safeParse({}).data).toEqual([]);
    for (const value of [{ count: 2 }, { lead: ['a'] }, ['a'], null, 'a'])
      expect(form.safeParse(value).success).toBe(false);
  });
});
