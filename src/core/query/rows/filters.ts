import { eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { fields } from '@/core/records/fields';
import type { Scope } from '@/core/scope';
import {
  table as tableEntity,
  type default as Table
} from '@/shared/entities/table';
import { BadRequest } from '@/core/errors';
import type { Order } from '@/shared/query/sort';
import { columns } from '@/shared/registries/filters/columns';
import { members, type Member } from '@/shared/registries/filters/members';
import type { Ruleset } from '@/shared/rules/match';

export const filters = (
  db: Database,
  scope: Scope,
  table: Table['id']
): Member[] => {
  const entities = db
    .select({ id: tableEntity.id, name: tableEntity.name })
    .from(tableEntity)
    .where(eq(tableEntity.workspaceId, scope.workspace))
    .all();

  return [
    members.membership(
      entities
        .filter(({ id }) => id !== table)
        .map(({ id, name }) => ({ value: id, label: name }))
    ),
    ...columns.members(
      fields
        .columns(db, table)
        .filter(({ workspaceId }) => workspaceId === scope.workspace)
    )
  ];
};

export const verify = (
  db: Database,
  scope: Scope,
  { rules, sort }: { rules?: Ruleset; sort?: Order },
  table: Table['id']
): void => {
  const column = sort && columns.id(sort.by) ? sort.by : undefined;

  if (!rules?.rules.length && !column) return;

  const messages = members.validate(filters(db, scope, table), {
    rules,
    sort: column
  });

  if (messages.length)
    throw new BadRequest(
      `Check these against filter_list for table ${table}: ${messages.join(
        '; '
      )}`
    );
};
