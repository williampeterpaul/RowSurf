import { query, type ListOpts } from '@/core/query/rows';
import { scan } from '@/core/query/scan';
import { events, type CellPatch, type Message } from '@/core/realtime';
import { fields } from '@/core/records/fields';
import { rows as rowRecords } from '@/core/records/rows';
import type { Scope } from '@/core/scope';
import type { Context } from '@/core/trpc';
import { columns as columnFilters } from '@/shared/registries/filters/columns';
import { members } from '@/shared/rules/match';
import { omit } from '@/shared/util';

const delay = { cells: 16, query: 250 };

/** Yields items pushed into a queue until `signal` aborts, calling `stop` once on exit. */
async function* stream<T>(
  signal: AbortSignal | undefined,
  start: (push: (item: T) => void) => () => void
): AsyncGenerator<T> {
  const queue: T[] = [];
  let notify: (() => void) | undefined;

  const wake = () => {
    notify?.();
    notify = undefined;
  };
  const push = (item: T) => {
    queue.push(item);
    wake();
  };
  const stop = start(push);

  signal?.addEventListener('abort', wake, { once: true });

  try {
    while (!signal?.aborted) {
      for (const item of queue.splice(0)) {
        if (signal?.aborted) break;
        yield item;
      }
      if (signal?.aborted) break;
      await new Promise<void>((resolve) => {
        notify = resolve;
      });
    }
  } finally {
    signal?.removeEventListener('abort', wake);
    stop();
  }
}

async function* rows(
  ctx: Context & { scope: Scope },
  input: { filters: ListOpts; early: boolean },
  signal?: AbortSignal
): AsyncGenerator<{ ids: Int32Array; final: boolean }> {
  const opts = input.filters;
  const statement = query.statement(ctx.db, ctx.scope, opts);
  const columns = fields.columns(ctx.db, opts.table);

  if (signal?.aborted) return;

  if (!statement) {
    yield { ids: new Int32Array(0), final: true };
    return;
  }

  const { sql, parameters } = statement;
  const dependencies = new Set([
    ...[...members(opts.rules), opts.sort?.by ?? ''].flatMap(
      (member) => columnFilters.id(member) ?? []
    ),
    ...(opts.query ? columns.filter(rowRecords.isText) : []).map(({ id }) => id)
  ]);

  yield* stream<{ ids: Int32Array; final: boolean }>(signal, (push) => {
    const owner = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    let writes = 0;

    const send = (ids: Int32Array, final: boolean) => push({ ids, final });
    const refresh = () => {
      if (timer) {
        writes++;
        return;
      }

      scan.run(owner, { sql, parameters, early: false, send });
      timer = setTimeout(() => {
        timer = undefined;

        if (writes) {
          writes = 0;
          refresh();
        }
      }, delay.query);
    };
    const receive = (message: Message) => {
      if (message.topic === 'row' && message.data.id === opts.table)
        return refresh();
      if (
        message.topic === 'cell' &&
        message.data.cells.some(
          (cell) => 'value' in cell && dependencies.has(cell.field)
        )
      )
        refresh();
    };

    events.on(ctx.scope.workspace, receive);
    scan.run(owner, { sql, parameters, early: input.early, send });

    return () => {
      events.off(ctx.scope.workspace, receive);
      scan.stop(owner);
      clearTimeout(timer);
    };
  });
}

async function* cells(
  ctx: Context & { scope: Scope },
  signal?: AbortSignal
): AsyncGenerator<CellPatch[]> {
  yield* stream<CellPatch[]>(signal, (push) => {
    const lookup = new Map<string, CellPatch>();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const receive = (message: Message) => {
      if (message.topic !== 'cell') return;

      for (const cell of message.data.cells)
        if (ctx.items.has(cell.item)) {
          const key = `${cell.item}:${cell.field}`;

          lookup.set(key, {
            ...lookup.get(key),
            ...omit(cell, 'metadata')
          });
        }

      if (lookup.size)
        timer ??= setTimeout(() => {
          timer = undefined;
          push([...lookup.values()]);
          lookup.clear();
        }, delay.cells);
    };

    events.on(ctx.scope.workspace, receive);

    return () => {
      events.off(ctx.scope.workspace, receive);
      clearTimeout(timer);
    };
  });
}

export const subscriptions = { rows, cells };
