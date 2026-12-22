import { TRPCError } from '@trpc/server';

import type Integration from '@/shared/entities/integration';
import { BadRequest } from '@/core/errors';
import { type Params, request } from '@/core/request';
import { Provider } from '@/core/rates/provider';

// Sent as JSON; anything else (strings, FormData) would be mangled
type Json = Record<string, unknown> | unknown[];

type Credential = {
  token?: string;
  headers?: Record<string, string>;
  params?: Params;
};

export type Auth = (token: string) => Credential;

export const auth = {
  bearer: (token: string): Credential => ({ token }),
  header:
    (name: string): Auth =>
    (token) => ({ headers: { [name]: token } }),
  query:
    (name: string): Auth =>
    (token) => ({ params: { [name]: token } })
};

/** A client for one connected account: its token on every request, and its limits counted for it alone once it is saved. */
export abstract class AccountApi extends Provider {
  protected abstract base: string;
  protected abstract auth: Auth;
  protected timeout = 60_000;

  constructor(protected integration: Integration) {
    super();
  }

  protected request<T = any>(init: {
    url: string;
    method: string;
    params?: Params;
    body?: Json;
    /** Set for a POST that only reads, so a call that may pass when made again is retried. */
    idempotent?: boolean;
  }): Promise<T> {
    const credential = this.auth(this.integration.token ?? '');

    return this.run(
      {},
      () =>
        request({
          ...credential,
          url: init.url,
          method: init.method,
          params: { ...credential.params, ...init.params },
          json: init.body,
          timeout: this.timeout,
          idempotent: init.idempotent
        }),
      { key: this.integration.id == null ? undefined : this.integration }
    );
  }

  protected get<T = any>(path: string, params?: Params): Promise<T> {
    return this.request<T>({
      url: `${this.base}${path}`,
      method: 'GET',
      params
    });
  }

  protected post<T = any>(path: string, body?: Json): Promise<T> {
    return this.request<T>({
      url: `${this.base}${path}`,
      method: 'POST',
      body
    });
  }

  protected put<T = any>(path: string, body?: Json): Promise<T> {
    return this.request<T>({ url: `${this.base}${path}`, method: 'PUT', body });
  }
}

export const mapError =
  (provider: string) =>
  (error: unknown): never => {
    throw error instanceof TRPCError && error.code !== 'TOO_MANY_REQUESTS'
      ? new BadRequest(`${provider}: ${error.message}`)
      : error;
  };
