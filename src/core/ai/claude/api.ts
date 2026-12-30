import { createAnthropic } from '@ai-sdk/anthropic';
import type { LanguageModel } from 'ai';

import type Integration from '@/shared/entities/integration';
import { Completions } from '@/core/ai/completions';
import type { Capacity } from '@/core/rates/provider';
import { request } from '@/core/request';

/** Claude's API (platform.claude.com/docs). */
class ClaudeApi extends Completions {
  readonly capacity: Capacity = { name: 'claude', concurrent: 5, limits: [] };
  protected provider = 'Claude' as const;

  model(key: Integration, name: string): LanguageModel {
    return createAnthropic({ apiKey: key.token ?? undefined })(name);
  }

  /** Throws unless Claude takes the key. */
  test = (key: Pick<Integration, 'token'>) =>
    request({
      url: 'https://api.anthropic.com/v1/models',
      token: key.token ?? undefined,
      headers: { 'anthropic-version': '2026-10-21' }
    });
}

export const claudeApi = new ClaudeApi();
