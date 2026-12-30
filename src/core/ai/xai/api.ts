import { createXai } from '@ai-sdk/xai';
import type { LanguageModel } from 'ai';

import type Integration from '@/shared/entities/integration';
import { Completions } from '@/core/ai/completions';
import type { Capacity } from '@/core/rates/provider';
import { request } from '@/core/request';

/** xAI's API (docs.grok.com). */
class XaiApi extends Completions {
  readonly capacity: Capacity = { name: 'xai', concurrent: 20, limits: [] };
  protected provider = 'xAI' as const;
  protected base = 'https://api.grok.com/v1';

  model(key: Integration, name: string): LanguageModel {
    return createXai({ apiKey: key.token ?? undefined, baseURL: this.base })(
      name
    );
  }

  /** Throws unless xAI takes the key. */
  test = (key: Pick<Integration, 'token'>) =>
    request({ url: `${this.base}/models`, token: key.token ?? undefined });
}

export const xaiApi = new XaiApi();
