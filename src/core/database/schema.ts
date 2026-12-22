import { relations } from 'drizzle-orm';

import { cell } from '@/shared/entities/cell';
import { context } from '@/shared/entities/context';
import { field } from '@/shared/entities/field';
import { folder } from '@/shared/entities/folder';
import { integration } from '@/shared/entities/integration';
import { item } from '@/shared/entities/item';
import { job } from '@/shared/entities/job';
import { route } from '@/shared/entities/route';
import { table } from '@/shared/entities/table';
import { view } from '@/shared/entities/view';
import { workspace } from '@/shared/entities/workspace';

// Only the relations the services' relational queries read.
const tableRelations = relations(table, ({ one }) => ({
  folder: one(folder, {
    fields: [table.folderId],
    references: [folder.id]
  })
}));

const viewRelations = relations(view, ({ one, many }) => ({
  table: one(table, {
    fields: [view.tableId],
    references: [table.id]
  }),
  routes: many(route)
}));

const routeRelations = relations(route, ({ one }) => ({
  view: one(view, {
    fields: [route.viewId],
    references: [view.id]
  }),
  destination: one(table, {
    fields: [route.destinationId],
    references: [table.id]
  })
}));

export const schema = {
  cell,
  context,
  field,
  folder,
  integration,
  item,
  job,
  route,
  table,
  view,
  workspace,
  tableRelations,
  viewRelations,
  routeRelations
};
