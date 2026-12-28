import { z } from 'zod';

import type { Database } from '@/core/database';
import type { Scope } from '@/core/scope';

/** read leaves the workspace as it was, write changes it, and destructive loses what can't be got back; spending usage is either of the first two. */
type Capability = 'read' | 'write' | 'destructive';

export interface Tool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  title: string;
  description: string;
  capability: Capability;
  openWorld?: boolean;
  input: S;
  preview?: (
    db: Database,
    scope: Scope,
    input: z.output<S>
  ) => Promise<object | undefined> | object | undefined;
  execute(
    db: Database,
    scope: Scope,
    input: z.output<S>
  ): Promise<Record<string, unknown>> | Record<string, unknown>;
}

const confirm = z.boolean().optional().describe('true after the user agrees');

export const defineTool = <S extends z.ZodObject>({
  preview,
  ...tool
}: Tool<S>): Tool =>
  (preview
    ? {
        ...tool,
        description: `${tool.description} If the result has confirm.required, nothing has changed yet. Show it to the user, then call again with confirm=true if they agree.`,
        input: tool.input.extend({ confirm }).strict(),
        async execute(
          db: Database,
          scope: Scope,
          { confirm, ...input }: z.output<S> & { confirm?: boolean }
        ) {
          const result = confirm
            ? undefined
            : await preview(db, scope, input as z.output<S>);

          return result
            ? { confirm: { required: true, ...result } }
            : tool.execute(db, scope, input as z.output<S>);
        }
      }
    : { ...tool, input: tool.input.strict() }) as unknown as Tool;
