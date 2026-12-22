import {
  generateText,
  Output,
  stepCountIs,
  wrapLanguageModel,
  type GenerateTextOnStepFinishCallback,
  type LanguageModel,
  type ToolSet
} from 'ai';
import type { z } from 'zod';

import type { Database } from '@/core/database';
import type Integration from '@/shared/entities/integration';
import { keys } from '@/core/keys';
import { Provider } from '@/core/rates/provider';
import { estimate } from '@/core/rates/tokens';

export type Options = {
  model?: string;
  providerOptions?: Record<string, any>;
  tools?: ToolSet;
  steps?: number;
  onStepFinish?: GenerateTextOnStepFinishCallback<ToolSet>;
};

type Model = Parameters<typeof wrapLanguageModel>[0]['model'];

export abstract class Completions extends Provider {
  protected timeout = 300_000;

  /** The provider whose key in Settings it calls with. */
  protected abstract provider: Parameters<typeof keys.provider>[1];

  abstract model(key: Integration, name?: string): LanguageModel;

  meterModel(key: Integration, name?: string): Model {
    return wrapLanguageModel({
      model: this.model(key, name) as Model,
      middleware: {
        specificationVersion: 'v3',
        wrapGenerate: ({ doGenerate, params }) =>
          this.run(
            { tokens: estimate([JSON.stringify(params.prompt)]) },
            doGenerate,
            {
              key,
              meter: ({ usage }) => ({
                inputTokens: usage.inputTokens.total,
                outputTokens: usage.outputTokens.total
              })
            }
          )
      }
    });
  }

  async object<T = any>(
    db: Database,
    system: string,
    schema: z.ZodType<T>,
    prompt: string,
    { tools, steps = 8, model, providerOptions, onStepFinish }: Options = {}
  ): Promise<T> {
    const key = keys.provider(db, this.provider);
    const result = await generateText({
      model: this.meterModel(key, model),
      system,
      prompt,
      tools,
      stopWhen: stepCountIs(steps),
      prepareStep: ({ stepNumber }) =>
        stepNumber === steps - 1 ? { toolChoice: 'none' } : undefined,
      output: Output.object({ schema: schema as any }),
      maxRetries: 0,
      timeout: { stepMs: this.timeout },
      providerOptions,
      onStepFinish
    });

    return result.output as T;
  }
}
