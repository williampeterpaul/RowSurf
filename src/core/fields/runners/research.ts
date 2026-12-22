import { openai } from '@ai-sdk/openai';
import type { ToolSet } from 'ai';

import type { Metadata, Value } from '@/shared/entities/cell';
import { render } from '@/core/ai/render';
import { openaiApi } from '@/core/ai/openai/api';
import { research as researchPrompt } from '@/core/registries/ai/fields/research';

import { question } from './shared';
import type { Runner } from './types';

type Action = { query?: string; queries?: string[]; url?: string | null };

export const research: Runner = {
  capacity: openaiApi.capacity,
  provider: 'OpenAI',
  ...question,
  execute: async (field, payload, db) => {
    const steps: NonNullable<Metadata['steps']> = [];
    const { value, ...metadata } = await openaiApi.object(
      db,
      render(researchPrompt.system),
      researchPrompt.schema(field),
      payload,
      {
        tools: {
          web_search: openai.tools.webSearch({ searchContextSize: 'low' })
        } as ToolSet,
        steps: 4,
        // OpenAI refuses to write summaries for an organization it hasn't verified.
        providerOptions: {
          openai: { reasoningEffort: 'low', reasoningSummary: null }
        },
        onStepFinish: (step) => {
          for (const part of step.content) {
            if (part.type === 'tool-error')
              steps.push({
                tool: part.toolName,
                input: {},
                error: String(part.error)
              });

            if (part.type === 'tool-result') {
              const { action } = (part.output ?? {}) as { action?: Action };

              steps.push({
                tool: part.toolName,
                input: {
                  query: action?.queries?.join(', ') ?? action?.query,
                  url: action?.url ?? undefined
                }
              });
            }
          }
        }
      }
    );

    if (steps.length && steps.every(({ error }) => error))
      return { error: 'Web search failed' };

    return {
      value: value as Value,
      metadata: {
        ...metadata,
        ...(steps.length && { steps })
      }
    };
  }
};
