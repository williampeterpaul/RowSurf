import { initTRPC } from '@trpc/server';
import { z } from 'zod';

import type { Database } from '@/core/database';
import type Item from '@/shared/entities/item';
import type { Scope } from '@/core/scope';
import { formatIssues, ref } from '@/shared/schema';

/** Per-connection state: the database handle and the row items the window holds. */
export type Context = {
  db: Database;
  items: Set<Item['id']>;
};

const t = initTRPC.context<Context>().create({
  isDev: false,
  errorFormatter: ({ shape, error }) => ({
    ...shape,
    message:
      error.code === 'INTERNAL_SERVER_ERROR'
        ? 'Unable to process request'
        : error.cause instanceof z.ZodError
        ? formatIssues(error.cause)
        : shape.message
  })
});

/** Builds a tRPC router on the core's context. */
export const createRouter = t.router;

/** A procedure that needs no workspace scope. */
export const procedure = t.procedure;

/** A procedure acting in a workspace, whose input names it and whose middleware sets `ctx.scope`. */
export const workspaceProcedure = procedure
  .input(z.object({ workspace: ref.workspace }))
  .use(({ ctx, input, next }) => {
    const scope: Scope = { workspace: input.workspace };

    return next({ ctx: { ...ctx, scope } });
  });
