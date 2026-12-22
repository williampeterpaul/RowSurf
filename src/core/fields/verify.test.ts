import { describe, it, expect } from 'vitest';

import type Field from '@/shared/entities/field';
import { token } from '@/shared/fields/prompt';
import { id } from '@/shared/testing/id';

import { verify } from './verify';

const ref = (n: number) => token.field(id(n));

const fieldInput = (
  data: Partial<Pick<Field, 'type' | 'control' | 'metadata' | 'condition'>> = {}
) => ({
  type: 'research' as const,
  control: 'text' as const,
  metadata: { prompt: '{{context:tone}}' },
  condition: null,
  ...data
});

describe('verify', () => {
  it("keeps the keys its type and control take, cleaned, and drops another's", () => {
    expect(
      verify(
        fieldInput({
          control: 'select',
          metadata: {
            prompt: ' {{context:tone}} ',
            options: ['Yes', ' Yes', 'No'],
            colour: 'red'
          }
        }),
        []
      ).metadata
    ).toEqual({ prompt: '{{context:tone}}', options: ['Yes', 'No'] });
    expect(
      verify(
        fieldInput({
          type: 'static',
          metadata: { prompt: '{{context:tone}}' }
        }),
        []
      ).metadata
    ).toEqual({});
  });

  it("says what is wrong in its type's or control's words", () => {
    expect(() => verify(fieldInput({ metadata: {} }), [])).toThrow(
      'A column needs a prompt'
    );
    expect(() => verify(fieldInput({ control: 'select' }), [])).toThrow(
      'A select column needs options'
    );
    expect(() =>
      verify(fieldInput({ type: 'decision', control: 'text' }), [])
    ).toThrow('A decision column cannot be text');
  });

  it('reads only columns to its left', () => {
    const values = {
      ...fieldInput({ metadata: { prompt: ref(2) } }),
      id: id(1)
    };

    expect(() => verify(values, [{ id: id(1) }, { id: id(2) }])).toThrow(
      'must be a column to the left'
    );
    expect(() => verify(values, [{ id: id(1) }])).toThrow(
      'must be a column to the left'
    );
    expect(verify(values, [{ id: id(2) }, { id: id(1) }]).metadata).toEqual({
      prompt: ref(2)
    });
  });
});

describe('action columns', () => {
  const action = (metadata: Record<string, unknown>) =>
    fieldInput({ type: 'action_webhook', control: 'boolean', metadata });
  const webhook = (content: Record<string, string>) => ({
    endpoint: 'https://example.com',
    content: Object.entries(content).map(([key, value]) => ({ key, value }))
  });

  it('reads its inputs off the columns it picks', () => {
    expect(() =>
      verify({ ...action(webhook({ fit: ref(2) })), id: id(1) }, [
        { id: id(1) },
        { id: id(2) }
      ])
    ).toThrow('must be a column to the left');
    expect(
      verify(action(webhook({ name: '{{context:tone}}' })), []).metadata
    ).toMatchObject({ content: [{ key: 'name', value: '{{context:tone}}' }] });
  });

  it('needs settings its type can act on, and something to send', () => {
    expect(() => verify(action(webhook({})), [])).toThrow(
      'An action needs at least one key'
    );
    expect(() =>
      verify(
        fieldInput({
          type: 'action_instantly',
          control: 'boolean',
          metadata: webhook({ email: '{{context:tone}}' })
        }),
        []
      )
    ).toThrow('Select an Instantly account');
  });

  it('takes HTTP JSON only when it parses, as an object for a query, and checks the inputs it reads', () => {
    const http = (metadata: object) =>
      fieldInput({
        type: 'action_http',
        control: 'json',
        metadata: {
          integration: id(30),
          format: 'json',
          ...metadata
        }
      });

    expect(
      verify(http({ body: ' {"name": "{{context:tone}}"} ' }), []).metadata
    ).toMatchObject({ format: 'json', body: '{"name": "{{context:tone}}"}' });
    expect(
      verify(http({ method: 'GET', body: '{"q": "{{context:tone}}"}' }), [])
        .metadata
    ).toMatchObject({ method: 'GET', format: 'json' });
    for (const method of ['POST', 'GET'])
      for (const body of ['{"name": {{context:tone}}}', ''])
        expect(() => verify(http({ method, body }), [])).toThrow(
          'Enter valid JSON, with variables in quotes'
        );
    for (const body of ['["{{context:tone}}"]', '"{{context:tone}}"', 'null'])
      expect(() => verify(http({ method: 'DELETE', body }), [])).toThrow(
        'A query needs a JSON object'
      );
    expect(
      verify(http({ format: 'form', body: '{' }), []).metadata
    ).toMatchObject({ format: 'form', body: '{' });
    expect(() => verify(http({ body: `{"x": "${ref(5)}"}` }), [])).toThrow(
      `${ref(5)} must be a column to the left of this one`
    );
  });

  it('holds only what its type returns', () => {
    const http = { integration: id(30) };

    expect(
      verify(
        fieldInput({ type: 'action_http', control: 'json', metadata: http }),
        []
      ).metadata
    ).toMatchObject({ method: 'POST', path: '', content: [] });
    expect(() =>
      verify(
        fieldInput({ type: 'action_http', control: 'text', metadata: http }),
        []
      )
    ).toThrow('A action_http column cannot be text');
    expect(() =>
      verify(
        fieldInput({
          type: 'action_webhook',
          control: 'text',
          metadata: webhook({ name: '{{context:tone}}' })
        }),
        []
      )
    ).toThrow('A action_webhook column cannot be text');
  });
});
