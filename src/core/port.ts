import { timingSafeEqual } from 'crypto';
import type { Server } from 'http';
import {
  callTRPCProcedure,
  getTRPCErrorFromUnknown,
  getTRPCErrorShape
} from '@trpc/server';
import type {
  TRPCClientOutgoingMessage,
  TRPCConnectionParamsMessage,
  TRPCResponseMessage
} from '@trpc/server/rpc';
import { parse, stringify } from 'devalue';
import { WebSocketServer, type WebSocket } from 'ws';

import { config } from '@/core/config';
import type { Database } from '@/core/database';
import type Item from '@/shared/entities/item';
import { scan } from '@/core/query/scan';
import { router } from '@/core/router';
import type { Context } from '@/core/trpc';
import { listener } from '@/shared/listener';
import { log } from '@/shared/log';

/** Serves one window over its socket using tRPC's WebSocket message shapes, each message devalue text so Dates and Int32Array ids arrive whole. */
const connect = (db: Database, socket: WebSocket): void => {
  const ctx: Context = { db, items: new Set<Item['id']>() };
  const subscriptions = new Map<
    TRPCClientOutgoingMessage['id'],
    AbortController
  >();

  const send = (message: TRPCResponseMessage) =>
    socket.send(stringify(message));

  const handle = async (message: TRPCClientOutgoingMessage) => {
    if (message.method === 'subscription.stop')
      return subscriptions.get(message.id)?.abort();

    const { id, method: type, params } = message;
    const { path, input } = params;
    const controller = new AbortController();

    if (type === 'subscription') subscriptions.set(id, controller);

    try {
      const result = await callTRPCProcedure({
        router,
        path,
        getRawInput: async () => input,
        ctx,
        type,
        signal: controller.signal,
        batchIndex: 0
      });

      if (type !== 'subscription')
        return send({ id, result: { type: 'data', data: result } });

      // Every subscription ends its iteration when its signal aborts.
      send({ id, result: { type: 'started' } });
      for await (const data of result as AsyncIterable<unknown>)
        send({ id, result: { type: 'data', data } });
      send({ id, result: { type: 'stopped' } });
    } catch (cause) {
      if (controller.signal.aborted) return;

      const error = getTRPCErrorFromUnknown(cause);
      const shape = getTRPCErrorShape({
        config: router._def._config,
        error,
        type,
        path,
        input,
        ctx
      });
      const meta = { type, path };

      if (error.code === 'INTERNAL_SERVER_ERROR')
        log.error('port request failed', error.cause ?? error, meta);
      else log.warn('port request failed', { ...meta, message: shape.message });

      send({ id, error: shape });
    } finally {
      if (type === 'subscription') {
        controller.abort();
        subscriptions.delete(id);
      }
    }
  };

  socket.on('message', (data) => void handle(parse(String(data))));
  socket.on('close', () =>
    subscriptions.forEach((controller) => controller.abort())
  );
};

/** In dev, Vite's pages may open the socket without the token, as a page in a browser has no preload to give it. */
const isTrusted = (origin?: string) =>
  !!config.origin && origin === config.origin;

/** Serves the window's socket on the core's listener, on this computer, to pages from the app, or in dev from Vite's server, each sending the token first. */
const listen = (db: Database, server: Server): void => {
  scan.start();
  new WebSocketServer({
    server,
    path: listener.path,
    verifyClient: ({ origin }: { origin: string }) =>
      origin === 'app://rowsurf' || isTrusted(origin)
  }).on('connection', (socket, req) =>
    socket.once('message', (data) => {
      const message = parse(String(data)) as TRPCConnectionParamsMessage;
      const input = Buffer.from(message.data?.token ?? '');
      const token = Buffer.from(config.tokens.socket);

      if (
        isTrusted(req.headers.origin) ||
        (input.length === token.length && timingSafeEqual(input, token))
      )
        return connect(db, socket);

      log.warn('socket refused', { origin: req.headers.origin });
      socket.close(1008, 'Send the token first');
    })
  );
};

export const port = { listen };
