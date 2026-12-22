import { describe, it, expect, vi } from 'vitest';
import { generateText } from 'ai';
import { MockLanguageModelV3 } from 'ai/test';

import type Integration from '@/shared/entities/integration';
import { Limit } from '@/core/rates/limit';
import type { Capacity } from '@/core/rates/provider';

import { Completions } from './completions';

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 }
};

const reply = {
  content: [{ type: 'text' as const, text: 'hi' }],
  finishReason: { unified: 'stop' as const, raw: undefined },
  usage,
  warnings: []
};

class TestCompletions extends Completions {
  readonly capacity: Capacity = {
    name: 'test',
    concurrent: 1,
    limits: [new Limit(10, 60_000, 'test:rpm')]
  };
  protected provider = 'OpenAI' as const;

  model() {
    return new MockLanguageModelV3({
      modelId: 'test-model',
      doGenerate: async () => reply
    });
  }
}

const key = {
  id: 'key',
  token: 'secret',
  limits: { concurrent: 1 }
} as Integration;

describe('Completions', () => {
  it('draws on its key for every generation, and meters what each used', async () => {
    const api = new TestCompletions();
    const used: unknown[] = [];
    const run = vi
      .spyOn(api, 'run')
      .mockImplementation(async (_draw, fn, options) => {
        const result = await fn();
        used.push(options?.meter?.(result));
        return result;
      });

    await generateText({ model: api.meterModel(key), prompt: 'one' });
    await generateText({ model: api.meterModel(key), prompt: 'two' });

    expect(run).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenCalledWith(
      { tokens: expect.any(Number) },
      expect.any(Function),
      { key, meter: expect.any(Function) }
    );
    expect(used).toEqual([
      { inputTokens: 10, outputTokens: 5 },
      { inputTokens: 10, outputTokens: 5 }
    ]);
  });
});
