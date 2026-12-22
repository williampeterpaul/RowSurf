import { sql, type SQL } from 'drizzle-orm';

const syntax = /("[^"]*"?|[()]|(?<![^\s()"])(?:AND|OR|NOT)(?![^\s()"]))/;
const terminators = [undefined, 'OR', ')'];

const boolean = (
  query: string | undefined,
  match: (text: string) => SQL
): SQL | undefined => {
  const tokens = (query ?? '')
    .replace(/[“”]/g, '"')
    .split(syntax)
    .filter((token) => token !== 'AND' && token.replace(/"/g, '').trim());

  let index = 0;

  const term = (): SQL | undefined => {
    const token = tokens[index];

    if (terminators.includes(token)) return undefined;

    index++;

    if (token === '(') {
      const node = or();
      if (tokens[index] === ')') index++;
      return node;
    }

    return match(token.replace(/"/g, '').trim().toLowerCase());
  };

  const not = (): SQL | undefined => {
    if (tokens[index] !== 'NOT') return term();

    index++;
    const node = not();

    return node && sql`NOT COALESCE(${node}, FALSE)`;
  };

  const and = (): SQL | undefined => {
    const nodes: SQL[] = [];

    while (!terminators.includes(tokens[index])) {
      const node = not();
      if (node) nodes.push(node);
    }

    return nodes.length > 1 ? sql`(${sql.join(nodes, sql` AND `)})` : nodes[0];
  };

  const or = (): SQL | undefined => {
    const nodes: SQL[] = [];
    const node = and();

    if (node) nodes.push(node);

    while (tokens[index] === 'OR') {
      index++;
      const entry = and();
      if (entry) nodes.push(entry);
    }

    return nodes.length > 1 ? sql`(${sql.join(nodes, sql` OR `)})` : nodes[0];
  };

  return or();
};

export const search = { boolean };
