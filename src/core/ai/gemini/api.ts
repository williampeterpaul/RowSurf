import { createGoogle } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';

import type Integration from '@/shared/entities/integration';
import { Completions } from '@/core/ai/completions';
import type { Capacity } from '@/core/rates/provider';
import { request } from '@/core/request';

/** Gemini's API (aistudio.google.com/docs). */
class GeminiApi extends Completions {
  readonly capacity: Capacity = { name: 'gemini', concurrent: 5, limits: [] };
  protected provider = 'Gemini' as const;

  model(key: Integration, name: string): LanguageModel {
    return createGoogle({ apiKey: key.token ?? undefined })(name);
  }

  /** Throws unless Gemini takes the key. */
  test = (key: Pick<Integration, 'token'>) =>
    request({
      url: 'https://generativelanguage.googleapis.com/v1beta/models',
      headers: { 'x-goog-api-key': key.token ?? '' }
    });
}

export const geminiApi = new GeminiApi();
