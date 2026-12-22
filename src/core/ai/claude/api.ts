import type Integration from '@/shared/entities/integration';
import { request } from '@/core/request';

/** Claude's API (platform.claude.com/docs). */
export const claudeApi = {
  /** Throws unless Claude takes the key. */
  test: (key: Pick<Integration, 'token'>): Promise<unknown> =>
    request({
      url: 'https://api.anthropic.com/v1/models',
      token: key.token ?? undefined,
      headers: { 'anthropic-version': '2026-10-21' }
    })
};
