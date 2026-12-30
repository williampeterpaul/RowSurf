import { on } from 'events';
import type { TRPCBuiltRouter } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import { csv } from '@/core/export/csv';
import { toolbar } from '@/core/query/where';
import { events, type Message } from '@/core/realtime';
import { cells as cellRecords } from '@/core/records/cells';
import { fields as fieldRecords } from '@/core/records/fields';
import { rows as rowRecords } from '@/core/records/rows';
import cells from '@/core/services/cells';
import context from '@/core/services/context';
import fields from '@/core/services/fields';
import folders from '@/core/services/folders';
import integrations from '@/core/services/integrations';
import jobs from '@/core/services/jobs';
import routes from '@/core/services/routes';
import rows from '@/core/services/rows';
import runs from '@/core/services/runs';
import tables from '@/core/services/tables';
import views from '@/core/services/views';
import workspaces from '@/core/services/workspaces';
import { subscriptions } from '@/core/subscriptions';
import { createRouter, procedure, workspaceProcedure } from '@/core/trpc';
import { mapError } from '@/core/vendors/account';
import { registry } from '@/core/vendors/registry';
import { window } from '@/core/window';
import { cell } from '@/shared/entities/cell';
import type Integration from '@/shared/entities/integration';
import { columnsExport } from '@/shared/export/columns';
import { ref } from '@/shared/schema';
import { selection } from '@/shared/selection';

/** What the window asks of the core over its socket, typed end to end. */
export const router = createRouter({
  workspace: createRouter({
    list: procedure.query(({ ctx }) => workspaces.list(ctx.db)),
    create: procedure
      .input(workspaces.schemas.create)
      .mutation(({ ctx, input }) => workspaces.create(ctx.db, input)),
    update: procedure
      .input(workspaces.schemas.update)
      .mutation(({ ctx, input }) => workspaces.update(ctx.db, input)),
    remove: procedure
      .input(z.object({ id: ref.workspace }))
      .mutation(({ ctx, input }) => workspaces.remove(ctx.db, input.id)),
    // The workspace's writes, the tools its agents execute and the tables they open; cells and rows reach the window through their own subscriptions.
    changes: workspaceProcedure.subscription(async function* ({ ctx, signal }) {
      try {
        for await (const [message] of on(events, ctx.scope.workspace, {
          signal
        }) as AsyncIterable<[Message]>)
          if (message.topic !== 'cell' && message.topic !== 'row')
            yield message;
      } catch (error) {
        if (!signal?.aborted) throw error;
      }
    })
  }),

  table: createRouter({
    list: workspaceProcedure.query(
      ({ ctx }) => tables.list(ctx.db, ctx.scope).data
    ),
    create: workspaceProcedure
      .input(tables.schemas.create)
      .mutation(({ ctx, input }) => tables.create(ctx.db, ctx.scope, input)),
    duplicate: workspaceProcedure
      .input(z.object({ id: ref.table }))
      .mutation(({ ctx, input }) =>
        tables.duplicate(ctx.db, input.id, ctx.scope)
      ),
    extract: workspaceProcedure
      .input(z.object({ id: ref.column }))
      .mutation(({ ctx, input }) =>
        tables.extract(ctx.db, input.id, ctx.scope)
      ),
    update: workspaceProcedure
      .input(tables.schemas.update)
      .mutation(({ ctx, input }) => tables.update(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(z.object({ id: ref.table }))
      .mutation(({ ctx, input }) => tables.remove(ctx.db, input.id, ctx.scope))
  }),

  row: createRouter({
    ids: workspaceProcedure
      .input(z.object({ filters: toolbar.rows, early: z.boolean() }))
      .subscription(({ ctx, input, signal }) => {
        window.filters.set(ctx.scope.workspace, input.filters);

        return subscriptions.rows(ctx, input, signal);
      }),
    read: workspaceProcedure
      .input(z.object({ table: ref.table, ids: z.array(z.number().int()) }))
      .query(({ ctx, input }) => {
        const columns = fieldRecords.columns(ctx.db, input.table);
        const items = rowRecords.items(ctx.db, input.table, input.ids);

        items.forEach((item) => ctx.items.add(item));

        return cellRecords.page(ctx.db, input.table, columns, items);
      }),
    items: workspaceProcedure
      .input(z.object({ table: ref.table, ids: z.array(z.number().int()) }))
      .query(({ ctx, input }) =>
        rowRecords.items(ctx.db, input.table, input.ids)
      ),
    drop: procedure
      .input(z.object({ items: z.array(ref.row) }))
      .mutation(({ ctx, input }) => {
        input.items.forEach((item) => ctx.items.delete(item));
      }),
    select: procedure
      .input(z.object({ items: z.array(ref.row) }))
      .mutation(({ input }) => {
        window.items = input.items;
      }),
    create: workspaceProcedure
      .input(rows.schemas.create)
      .mutation(({ ctx, input }) => rows.create(ctx.db, ctx.scope, input)),
    link: workspaceProcedure
      .input(rows.schemas.link)
      .mutation(({ ctx, input }) => rows.link(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(rows.schemas.remove)
      .mutation(({ ctx, input }) => rows.remove(ctx.db, ctx.scope, input)),
    export: workspaceProcedure
      .input(
        z.object({
          where: toolbar.rows,
          items: z.array(ref.row).min(1).max(selection.max).optional(),
          columns: z.array(z.string().max(64)).min(1).max(200)
        })
      )
      .query(({ ctx, input: { where, items, columns: ids } }) => {
        const columns = fieldRecords.columns(ctx.db, where.table);
        const list = ids.flatMap(
          (id) => columnsExport.resolve(id, columns) ?? []
        );
        const { data } = rows.list(ctx.db, ctx.scope, {
          ...where,
          items
        });

        return csv.format(list, data);
      })
  }),

  run: createRouter({
    create: workspaceProcedure
      .input(runs.schemas.create)
      .mutation(({ ctx, input }) => runs.create(ctx.db, ctx.scope, input))
  }),

  field: createRouter({
    list: workspaceProcedure
      .input(fields.schemas.list)
      .query(({ ctx, input }) => fields.list(ctx.db, ctx.scope, input)),
    create: workspaceProcedure
      .input(fields.schemas.create)
      .mutation(({ ctx, input }) => fields.create(ctx.db, ctx.scope, input)),
    ensure: workspaceProcedure
      .input(fields.schemas.ensure)
      .mutation(({ ctx, input }) => fields.ensure(ctx.db, ctx.scope, input)),
    update: workspaceProcedure
      .input(fields.schemas.update)
      .mutation(({ ctx, input }) => fields.update(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(z.object({ id: ref.column }))
      .mutation(({ ctx, input }) => fields.remove(ctx.db, input.id, ctx.scope)),
    counts: workspaceProcedure
      .input(z.object({ id: ref.column, where: toolbar.rows }))
      .query(({ ctx, input: { id, where } }) =>
        fields
          .counts(ctx.db, ctx.scope, {
            table: where.table,
            fields: [id],
            where
          })
          .get(id)
      )
  }),

  cell: createRouter({
    patches: workspaceProcedure.subscription(({ ctx, signal }) =>
      subscriptions.cells(ctx, signal)
    ),
    metadata: workspaceProcedure
      .input(z.object({ item: ref.row, field: ref.column }))
      .query(({ ctx, input }) => {
        const entity = ctx.db
          .select({ metadata: cell.metadata })
          .from(cell)
          .where(
            and(eq(cell.itemId, input.item), eq(cell.fieldId, input.field))
          )
          .get();

        return entity?.metadata ?? null;
      }),
    update: workspaceProcedure
      .input(cells.schemas.update)
      .mutation(({ ctx, input }) => cells.update(ctx.db, ctx.scope, input))
  }),

  folder: createRouter({
    move: workspaceProcedure
      .input(folders.schemas.move)
      .mutation(({ ctx, input }) => folders.move(ctx.db, ctx.scope, input))
  }),

  view: createRouter({
    list: workspaceProcedure
      .input(views.schemas.list)
      .query(({ ctx, input }) => views.list(ctx.db, ctx.scope, input)),
    create: workspaceProcedure
      .input(views.schemas.create)
      .mutation(({ ctx, input }) => views.create(ctx.db, ctx.scope, input)),
    update: workspaceProcedure
      .input(views.schemas.update)
      .mutation(({ ctx, input }) => views.update(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(z.object({ id: ref.view }))
      .mutation(({ ctx, input }) => views.remove(ctx.db, input.id, ctx.scope))
  }),

  route: createRouter({
    create: workspaceProcedure
      .input(routes.schemas.create)
      .mutation(({ ctx, input }) => routes.create(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(routes.schemas.remove)
      .mutation(({ ctx, input }) => routes.remove(ctx.db, ctx.scope, input))
  }),

  job: createRouter({
    list: workspaceProcedure
      .input(jobs.schemas.list.omit({ take: true, skip: true }))
      .query(({ ctx, input }) => jobs.list(ctx.db, ctx.scope, input).data),
    remove: workspaceProcedure
      .input(z.object({ id: ref.job }))
      .mutation(({ ctx, input }) => jobs.remove(ctx.db, input.id, ctx.scope))
  }),

  integration: createRouter({
    list: procedure.query(({ ctx }) => integrations.list(ctx.db).data),
    create: procedure
      .input(integrations.schemas.create)
      .mutation(async ({ ctx, input }) => {
        await registry.tests[input.provider]?.(input as Integration).catch(
          mapError(input.provider)
        );

        return integrations.create(ctx.db, input);
      }),
    update: procedure
      .input(integrations.schemas.update)
      .mutation(async ({ ctx, input }) => {
        const { provider } = integrations.get(ctx.db, input.id);

        if (input.token)
          await registry.tests[provider]?.({
            ...input,
            provider
          } as Integration).catch(mapError(provider));

        return integrations.update(ctx.db, input);
      }),
    remove: procedure
      .input(z.object({ id: ref.integration }))
      .mutation(({ ctx, input }) => integrations.remove(ctx.db, input.id)),
    query: procedure
      .input(
        z.object({ id: ref.integration, feature: z.enum(registry.features) })
      )
      .query(({ ctx, input }) =>
        registry.query(ctx.db, input.id, input.feature)
      )
  }),

  catalog: createRouter({
    search: procedure
      .input(z.object({ integration: ref.integration, query: z.string() }))
      .query(({ ctx, input }) =>
        registry.catalog(ctx.db, input.integration).search(input.query)
      ),
    get: procedure
      .input(z.object({ integration: ref.integration, id: z.string() }))
      .query(({ ctx, input }) =>
        registry.catalog(ctx.db, input.integration).get(input.id)
      )
  }),

  context: createRouter({
    get: workspaceProcedure.query(({ ctx }) => context.get(ctx.db, ctx.scope)),
    create: workspaceProcedure
      .input(context.schemas.create)
      .mutation(({ ctx, input }) => context.create(ctx.db, ctx.scope, input)),
    update: workspaceProcedure
      .input(context.schemas.update)
      .mutation(({ ctx, input }) => context.update(ctx.db, ctx.scope, input)),
    remove: workspaceProcedure
      .input(z.object({ key: ref.context }))
      .mutation(({ ctx, input }) =>
        context.remove(ctx.db, input.key, ctx.scope)
      )
  })
});

// Devalue keeps Date and Int32Array whole, unlike tRPC's default JSON serialization.
export type Router = typeof router extends TRPCBuiltRouter<
  infer Root,
  infer Record
>
  ? TRPCBuiltRouter<Omit<Root, 'transformer'> & { transformer: true }, Record>
  : typeof router;
