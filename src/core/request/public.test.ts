import {
  createServer,
  type IncomingHttpHeaders,
  type Server,
  type ServerResponse
} from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createRequest, isPublic, request } from './public';

type Entry = {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
  body: string;
};

const requests: Entry[] = [];

const routes: Record<string, (res: ServerResponse) => void> = {
  '/echo': (res) => res.writeHead(200).end(' ok\n'),
  '/empty': (res) => res.writeHead(204).end(),
  '/long': (res) => res.writeHead(200).end('a'.repeat(200 * 1024)),
  '/slow': () => undefined,
  '/refused': (res) =>
    res
      .writeHead(400, { 'content-type': 'application/json' })
      .end('{"message":"Bad key"}'),
  '/limited': (res) => res.writeHead(429, { 'retry-after': '3' }).end(),
  '/moved': (res) => res.writeHead(302, { location: '/echo' }).end()
};

const server: Server = createServer((req, res) => {
  let body = '';

  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    requests.push({
      method: req.method ?? '',
      path: req.url ?? '',
      headers: req.headers,
      body
    });
    routes[req.url ?? '']?.(res);
  });
});

let port = 0;

const open = createRequest(() => true);

const get = (path: string, limit = 64 * 1024, timeout = 1000) =>
  open({
    method: 'GET',
    url: `http://localhost:${port}${path}`,
    headers: new Headers(),
    body: null,
    limit,
    timeout
  });

beforeAll(
  () =>
    new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', () => {
        port = (server.address() as AddressInfo).port;
        resolve();
      })
    )
);

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(() => {
  requests.length = 0;
});

describe('createRequest', () => {
  it('sends the method, headers and body to the address it checked, by its name', async () => {
    expect(
      await open({
        method: 'POST',
        url: `http://localhost:${port}/echo`,
        headers: new Headers({ 'x-team': 'growth' }),
        body: '{"name":"ada"}',
        limit: 64 * 1024,
        timeout: 1000
      })
    ).toBe(' ok\n');

    expect(requests).toMatchObject([
      {
        method: 'POST',
        path: '/echo',
        headers: { 'x-team': 'growth', host: `localhost:${port}` },
        body: '{"name":"ada"}'
      }
    ]);
  });

  it('returns null when the endpoint says nothing', async () => {
    expect(await get('/empty')).toBeNull();
  });

  it('stops reading a response at its limit', async () => {
    expect(await get('/long', 1024)).toHaveLength(1024);
  });

  it('gives up on an endpoint that takes too long', async () => {
    await expect(get('/slow', 1024, 50)).rejects.toThrow(
      'The endpoint took too long to respond'
    );
  });

  it('throws what a failed request said, waiting out a rate limit', async () => {
    await expect(get('/refused')).rejects.toMatchObject({
      statusCode: 400,
      message: 'Bad key'
    });
    await expect(get('/limited')).rejects.toMatchObject({
      statusCode: 429,
      retryAfter: 5
    });
  });

  it('refuses to follow a redirect, saying where it pointed', async () => {
    await expect(get('/moved')).rejects.toThrow(
      'The endpoint redirected to /echo'
    );

    expect(requests.map(({ path }) => path)).toEqual(['/moved']);
  });
});

describe('request', () => {
  it('refuses an internal address, by name or as written, before sending anything', async () => {
    for (const host of ['127.0.0.1', 'localhost', '[::1]'])
      await expect(
        request({
          method: 'GET',
          url: `http://${host}:${port}/echo`,
          headers: new Headers(),
          body: null,
          limit: 1024,
          timeout: 1000
        })
      ).rejects.toThrow('is not on the public internet');

    expect(requests).toEqual([]);
  });
});

describe('isPublic', () => {
  it.each([['8.8.8.8'], ['160.79.104.10'], ['2607:6bc0::10']])(
    'allows %s',
    (address) => {
      expect(isPublic(address)).toBe(true);
    }
  );

  it.each([
    ['0.0.0.0'],
    ['10.0.0.8'],
    ['100.64.0.1'],
    ['127.0.0.1'],
    ['169.254.169.254'],
    ['172.16.5.4'],
    ['192.0.2.1'],
    ['192.168.1.1'],
    ['198.18.0.1'],
    ['224.0.0.1'],
    ['255.255.255.255'],
    ['::'],
    ['::1'],
    ['::ffff:127.0.0.1'],
    ['::ffff:a9fe:a9fe'],
    ['64:ff9b::a00:1'],
    ['2001:db8::1'],
    ['2002:a00:1::1'],
    ['fc00::1'],
    ['fe80::1'],
    ['ff02::1']
  ])('refuses %s', (address) => {
    expect(isPublic(address)).toBe(false);
  });
});
