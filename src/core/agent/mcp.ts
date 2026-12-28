import { timingSafeEqual } from 'crypto';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse
} from 'http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { StatusCodes, getReasonPhrase } from 'http-status-codes';

import type { Database } from '@/core/database';
import { workspace as table } from '@/shared/entities/workspace';
import { render } from '@/core/ai/render';
import { config } from '@/core/config';
import { log } from '@/shared/log';
import { publish } from '@/core/realtime';
import type { Scope } from '@/core/scope';
import { rowsurf } from '@/core/registries/ai/rowsurf';

import { tools } from './tools';

const hostnames = ['127.0.0.1', 'localhost'];

const instructions = render(rowsurf);

const server = (db: Database, scope: Scope) => {
  const mcp = new McpServer(
    { name: 'rowsurf', version: '1.0.0' },
    { instructions }
  );

  for (const tool of tools)
    mcp.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        annotations: {
          readOnlyHint: tool.capability === 'read',
          destructiveHint: tool.capability === 'destructive',
          openWorldHint: tool.openWorld === true
        }
      },
      async (input) => {
        try {
          const result = await tool.execute(db, scope, input);

          publish(scope.workspace, 'tool', {
            tool: tool.name,
            type: result.type
          });

          return {
            content: [{ type: 'text', text: JSON.stringify(result) }],
            isError: false
          };
        } catch (error) {
          throw error instanceof TRPCError
            ? error
            : new Error('Unable to process request');
        }
      }
    );

  return mcp;
};

const respond = (res: ServerResponse, status: number, body: object) =>
  res
    .writeHead(status, { 'content-type': 'application/json' })
    .end(JSON.stringify(body));

const handle = async (
  db: Database,
  req: IncomingMessage,
  res: ServerResponse
) => {
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';
  const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1');
  const [, workspace] = /^\/api\/mcp\/([^/]+)$/.exec(pathname) ?? [];

  const warn = (status: number, message: string) => {
    log.warn('request failed', {
      method: req.method,
      url: req.url,
      status,
      message
    });
    respond(res, status, { error: message });
  };

  if (!workspace)
    return warn(StatusCodes.NOT_FOUND, getReasonPhrase(StatusCodes.NOT_FOUND));

  if (
    !hostnames.includes(host.split(':')[0]) ||
    (origin && origin !== `http://${host}`)
  )
    return warn(StatusCodes.FORBIDDEN, 'Requests must come from this computer');

  const input = Buffer.from(bearer);
  const token = Buffer.from(config.tokens.mcp);

  if (input.length !== token.length || !timingSafeEqual(input, token))
    return warn(
      StatusCodes.UNAUTHORIZED,
      getReasonPhrase(StatusCodes.UNAUTHORIZED)
    );

  if (
    !db
      .select({ id: table.id })
      .from(table)
      .where(eq(table.id, workspace))
      .get()
  )
    return warn(StatusCodes.NOT_FOUND, `Workspace ${workspace} not found`);

  // Clients GET an event stream after connecting; 405 is the protocol's answer that this stateless server has none, so it isn't logged.
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    return respond(res, StatusCodes.METHOD_NOT_ALLOWED, {
      error: `Method ${req.method} not allowed`
    });
  }

  const mcp = server(db, { workspace });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  res.on('close', () => mcp.close());

  await mcp.connect(transport);

  return transport.handleRequest(req, res);
};

/** Serves each workspace's tools at /api/mcp/:workspace on this computer, to the agents given the token, and resolves with the listener, which serves the window's socket too. */
const listen = (db: Database, port: number): Promise<Server> =>
  new Promise((resolve, reject) => {
    const server = createServer((req, res) =>
      handle(db, req, res).catch((error) => {
        log.error('request failed', error, {
          method: req.method,
          url: req.url,
          status: StatusCodes.INTERNAL_SERVER_ERROR
        });

        respond(res, StatusCodes.INTERNAL_SERVER_ERROR, {
          error: 'Unable to process request'
        });
      })
    )
      .once('error', reject)
      .listen(port, '127.0.0.1', () => resolve(server));
  });

export const mcp = { server, listen };
