import type { Value } from '@/shared/entities/cell';
import { claudeApi } from '@/core/ai/claude/api';
import { geminiApi } from '@/core/ai/gemini/api';
import { openaiApi } from '@/core/ai/openai/api';
import { render } from '@/core/ai/render';
import { xaiApi } from '@/core/ai/xai/api';
import { retryDelay } from '@/core/engine/errors';
import { completion as completionPrompt } from '@/core/registries/ai/fields/completion';
import { models, type Model } from '@/shared/fields/models';

import { ai } from './shared';
import type { Runner } from './types';

const apis = {
  OpenAI: openaiApi,
  Claude: claudeApi,
  xAI: xaiApi,
  Gemini: geminiApi
};

export const completion: Runner = {
  capacity: { name: 'completion', concurrent: 5, limits: [] },
  ...ai,
  execute: async (field, payload, db) => {
    const model = field.metadata.model as Model;

    try {
      const { value } = await apis[models[model].provider].object(
        db,
        render(completionPrompt.system),
        completionPrompt.schema(field),
        payload,
        {
          model,
          providerOptions: {
            // OpenAI refuses to write summaries for an organization it hasn't verified.
            openai: { reasoningEffort: 'low', reasoningSummary: null },
            anthropic: { effort: 'low' },
            // xAI refuses to store a response for a team with zero data retention.
            xai: { reasoningEffort: 'low', store: false },
            google: { thinkingConfig: { thinkingLevel: 'low' } }
          }
        }
      );

      return { value: value as Value };
    } catch (error) {
      if (retryDelay(error) !== undefined) throw error;

      return { error: (error as Error).message || 'Unknown error' };
    }
  }
};
