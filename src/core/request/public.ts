import { lookup } from 'node:dns/promises';
import { request as http, type IncomingMessage } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP } from 'node:net';

import { describe, HttpError, parseRetryAfter, retryFallback } from '.';

export type PublicRequest = {
  method: string;
  url: string;
  headers: Headers;
  body: string | null;
  limit: number;
  timeout: number;
};

const blockList = new BlockList();

for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4]
] as const)
  blockList.addSubnet(address, prefix, 'ipv4');

for (const [address, prefix] of [
  ['::', 127],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8]
] as const)
  blockList.addSubnet(address, prefix, 'ipv6');

export const isPublic = (address: string): boolean =>
  !blockList.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const responseError = (response: IncomingMessage, text: string) => {
  const status = response.statusCode ?? 0;
  const headers = new Headers(
    Object.entries(response.headers).flatMap(([name, value]) =>
      (Array.isArray(value) ? value : [value ?? '']).map(
        (entry): [string, string] => [name, entry]
      )
    )
  );

  return new HttpError(
    status,
    describe(parseBody(text), status),
    status === 429 ? parseRetryAfter(headers) ?? retryFallback : undefined
  );
};

export const createRequest =
  (fn: (address: string) => boolean) =>
  async ({
    method,
    url,
    headers,
    body,
    limit,
    timeout
  }: PublicRequest): Promise<string | null> => {
    const target = new URL(url);
    const addresses = await lookup(target.hostname.replace(/^\[|\]$/g, ''), {
      all: true,
      order: 'ipv4first'
    });

    if (!addresses.length || addresses.some(({ address }) => !fn(address)))
      throw new Error(`${target.hostname} is not on the public internet`);

    return new Promise((resolve, reject) => {
      const client = target.protocol === 'https:' ? https : http;
      const clientRequest = client(
        {
          method,
          host: addresses[0].address,
          port: target.port || undefined,
          servername: target.hostname,
          path: target.pathname + target.search,
          headers: { ...Object.fromEntries(headers), host: target.host }
        },
        (response) => {
          const status = response.statusCode ?? 0;
          let text = '';

          response.setEncoding('utf8');
          response.on('data', (chunk: string) => {
            text += chunk;
            if (text.length >= limit) response.destroy();
          });
          response.on('close', () => {
            if (status >= 200 && status < 300)
              return resolve(text.slice(0, limit) || null);
            if (status >= 300 && status < 400)
              return reject(
                new Error(
                  `The endpoint redirected to ${response.headers.location}`
                )
              );

            return reject(responseError(response, text));
          });
        }
      );

      const deadline = setTimeout(
        () =>
          clientRequest.destroy(
            new Error('The endpoint took too long to respond')
          ),
        timeout
      );

      clientRequest.on('close', () => clearTimeout(deadline));
      clientRequest.on('error', reject);
      clientRequest.end(body ?? undefined);
    });
  };

export const request = createRequest(isPublic);
