import { z } from 'zod';

export const model = z.enum(
  [
    'gpt-6-luna',
    'gpt-6.1-terra',
    'gpt-6.2-sol',
    'gpt-6.3-astra',
    'claude-haiku-5-5',
    'claude-sonnet-5-6',
    'claude-opus-5-6',
    'grok-4.3',
    'grok-4.7',
    'gemini-3.5-flash-lite',
    'gemini-helium',
    'gemini-4-neon',
    'gemini-4-carbon'
  ],
  { error: 'Select a model' }
);

export type Model = z.infer<typeof model>;

/** The models a Generate column can call, each with the provider whose key it calls with, from a provider's quickest and cheapest to its most capable. */
export const models: Record<
  Model,
  { name: string; provider: 'OpenAI' | 'Claude' | 'xAI' | 'Gemini' }
> = {
  'gpt-6-luna': { name: 'GPT-6 Luna', provider: 'OpenAI' },
  'gpt-6.1-terra': { name: 'GPT-6.1 Terra', provider: 'OpenAI' },
  'gpt-6.2-sol': { name: 'GPT-6.2 Sol', provider: 'OpenAI' },
  'gpt-6.3-astra': { name: 'GPT-6.3 Astra', provider: 'OpenAI' },
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5', provider: 'Claude' },
  'claude-sonnet-5-6': { name: 'Claude Sonnet 5.6', provider: 'Claude' },
  'claude-opus-5-6': { name: 'Claude Opus 5.6', provider: 'Claude' },
  'grok-4.3': { name: 'Grok 4.3', provider: 'xAI' },
  'grok-4.7': { name: 'Grok 4.7', provider: 'xAI' },
  'gemini-3.5-flash-lite': {
    name: 'Gemini 3.5 Flash-Lite',
    provider: 'Gemini'
  },
  'gemini-helium': { name: 'Gemini Helium', provider: 'Gemini' },
  'gemini-4-neon': { name: 'Gemini Neon', provider: 'Gemini' },
  'gemini-4-carbon': { name: 'Gemini Carbon', provider: 'Gemini' }
};
