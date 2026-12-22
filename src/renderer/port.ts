import { TRPCClientError, type TRPCLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import type {
  TRPCClientOutgoingMessage,
  TRPCResponseMessage,
  TRPCResultMessage
} from '@trpc/server/rpc';
import { parse, stringify } from 'devalue';

import type { Router } from '@/core/router';
import type { Port } from '@/preload';
import { listener } from '@/shared/listener';

declare global {
  interface Window {
    port?: Port;
  }
}

type Entry = {
  type: 'query' | 'mutation' | 'subscription';
  next: (result: TRPCResultMessage<unknown>['result']) => void;
  error: (error: TRPCClientError<Router>) => void;
  complete: () => void;
};

const requests = new Map<TRPCResponseMessage['id'], Entry>();

let count = 0;

const receive = (message: TRPCResponseMessage) => {
  const entry = requests.get(message.id);

  if (!entry) return;

  if ('error' in message) {
    requests.delete(message.id);
    entry.error(TRPCClientError.from(message));
    return;
  }

  entry.next(message.result);

  if (entry.type !== 'subscription' || message.result.type === 'stopped') {
    requests.delete(message.id);
    entry.complete();
  }
};

// The core's socket, opened as the page starts so its handshake overlaps the page's boot. A page opened in a browser, in dev, has no preload: it opens the dev core's socket without the token, which the core lets Vite's pages leave out.
const connection = (async (): Promise<WebSocket> => {
  const { url, token } = await (window.port?.connect() ?? {
    url: `ws://127.0.0.1:${listener.dev}${listener.path}`,
    token: ''
  });
  const socket = new WebSocket(url);

  socket.onmessage = ({ data }) => receive(parse(data));
  await new Promise((resolve) => (socket.onopen = resolve));
  socket.send(stringify({ method: 'connectionParams', data: { token } }));

  return socket;
})();

const send = (message: TRPCClientOutgoingMessage): void => {
  connection.then((socket) => socket.send(stringify(message)));
};

/** Terminating tRPC link over the core's socket, in devalue text as the core sends it. */
export const port: TRPCLink<Router> =
  () =>
  ({ op }) =>
    observable((observer) => {
      const id = ++count;

      requests.set(id, {
        type: op.type,
        next: (result) => observer.next({ result, context: op.context }),
        error: (error) => observer.error(error),
        complete: () => observer.complete()
      });

      send({
        id,
        method: op.type,
        params: { path: op.path, input: op.input }
      });

      return () => {
        if (!requests.delete(id)) return;
        if (op.type === 'subscription')
          send({ id, method: 'subscription.stop' });
      };
    });
