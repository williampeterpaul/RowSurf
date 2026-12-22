import { describe, it, expect } from 'vitest';

import { id } from '@/shared/testing/id';

import { prompt, references, token } from './prompt';

describe('references', () => {
  it('reads the fields and context entries a prompt names, each once, in order', () => {
    expect(
      references.prompt(
        `Is {{ field:${id(
          3
        )} }} a fit for {{context:audience}}, given {{field:${id(
          12
        )}}}, {{context:audience}} and {{field:${id(3)}}}?`
      )
    ).toEqual({
      fields: [id(3), id(12)],
      context: ['audience']
    });
  });

  it('reads nothing from no prompt, or from braces that name nothing', () => {
    expect(references.prompt(null)).toEqual({
      fields: [],
      context: []
    });
    expect(
      references.prompt(
        '{{}} {{field:}} {{context:}} {{context:Tone}} {{Head line}}'
      )
    ).toEqual({ fields: [], context: [] });
  });
});

describe('token.fill', () => {
  it('fills each token in, leaving nothing where a value is missing', () => {
    expect(
      token.fill(
        `{{field:${id(1)}}} ({{field:${id(3)}}}), {{field:${id(
          2
        )}}} staff, hiring: {{field:${id(4)}}}. {{field:${id(5)}}}`,
        {
          [`field:${id(1)}`]: 'Ada',
          [`field:${id(3)}`]: 'CTO',
          [`field:${id(2)}`]: 40,
          [`field:${id(4)}`]: true
        }
      )
    ).toBe('Ada (CTO), 40 staff, hiring: Yes.');
  });

  it('fills a context entry in by its key', () => {
    expect(
      token.fill('Write in this tone: {{context:tone}}', {
        'context:tone': 'Plain and warm'
      })
    ).toBe('Write in this tone: Plain and warm');
  });

  it('writes a date as its day', () => {
    expect(
      token.fill(`On {{field:${id(1)}}}`, {
        [`field:${id(1)}`]: new Date('2024-05-02T10:00:00.000Z')
      })
    ).toBe('On 2024-05-02');
  });
});

describe('prompt.format', () => {
  it("writes an object's properties by name, leaving out those it has no value for", () => {
    expect(
      prompt.format({
        Round: 'Seed',
        Raised: 2000000,
        Hiring: false,
        Lead: null
      })
    ).toBe('Round: Seed; Raised: 2000000; Hiring: No');
    expect(prompt.format(['a', 'b'])).toBe('a,b');
  });
});

describe('token.isQuoted', () => {
  it('finds a column inside a string or a regular expression, but not one used as a value, in a template slot or in a comment', () => {
    expect(token.isQuoted(`'{{field:${id(1)}}}' === 'CTO'`)).toBe(true);
    expect(token.isQuoted(`\`at {{field:${id(2)}}}\``)).toBe(true);
    expect(
      token.isQuoted(`{{field:${id(1)}}} === 'it\\'s {{field:${id(2)}}}'`)
    ).toBe(true);
    expect(token.isQuoted(`/{{field:${id(2)}}}/i.test('Acme')`)).toBe(true);
    expect(token.isQuoted(`\`at \${{field:${id(2)}}}\``)).toBe(true);
    expect(token.isQuoted(`'\\{{field:${id(1)}}}' === 'CTO'`)).toBe(true);
    expect(token.isQuoted(`{{field:${id(1)}}} === 'CTO'`)).toBe(false);
    expect(token.isQuoted(`\`at \${ {{field:${id(2)}}} }\``)).toBe(false);
    expect(token.isQuoted(`\`at \${{{field:${id(2)}}}}\``)).toBe(false);
    expect(token.isQuoted(`{{field:${id(1)}}} // '{{field:${id(2)}}}'`)).toBe(
      false
    );
    expect(
      token.isQuoted(
        `{{field:${id(1)}}}.replace(/[/']/g, '') + ' ' + {{field:${id(2)}}}`
      )
    ).toBe(false);
    expect(
      token.isQuoted(`{{field:${id(1)}}} / 2 > {{field:${id(2)}}} / 3`)
    ).toBe(false);
    expect(
      token.isQuoted(`{{field:${id(1)}}} /* all */ / {{field:${id(2)}}}`)
    ).toBe(false);
    expect(token.isQuoted(`{{field:${id(1)}}}++ / {{field:${id(2)}}}`)).toBe(
      false
    );
  });
});

describe('prompt.script', () => {
  it('reads what its description names, or its code without one, and asks for a column read as a value', () => {
    const issues = (value: unknown) =>
      prompt.script
        .safeParse(value)
        .error?.issues.map(({ path, message }) => [path.join('.'), message]);

    expect(
      references.script({
        prompt: `Over 50 {{field:${id(1)}}}`,
        code: `{{field:${id(2)}}}`
      }).fields
    ).toEqual([id(1)]);
    expect(references.script({ code: `{{field:${id(2)}}}` }).fields).toEqual([
      id(2)
    ]);
    expect(issues(undefined)).toEqual([
      ['', 'Describe it, or write its JavaScript']
    ]);
    expect(issues({ prompt: 'Always' })).toEqual([
      ['prompt', 'It needs to read a column']
    ]);
    expect(issues({ code: `'{{field:${id(1)}}}'` })).toEqual([
      ['code', 'Use a column as a value, outside quotes']
    ]);
    expect(issues({ code: `{{field:${id(1)}}}` })).toBeUndefined();
  });
});
