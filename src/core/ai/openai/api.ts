import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';

import type Integration from '@/shared/entities/integration';
import { Completions } from '@/core/ai/completions';
import type { Capacity } from '@/core/rates/provider';
import { request } from '@/core/request';

class OpenAiApi extends Completions {
  readonly capacity: Capacity = { name: 'openai', concurrent: 50, limits: [] };
  protected provider = 'OpenAI' as const;

  model(key: Integration, name = 'gpt-6-luna'): LanguageModel {
    return createOpenAI({ apiKey: key.token ?? undefined })(name);
  }

  /** Throws unless OpenAI takes the key. */
  test = (key: Pick<Integration, 'token'>) =>
    request({
      url: 'https://api.openai.com/v1/models',
      token: key.token ?? undefined
    });
}

export const openaiApi = new OpenAiApi();
