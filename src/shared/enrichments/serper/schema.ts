import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content, type ToolInput } from '../shared';

const tool = z.enum(['search', 'news', 'places'], { error: 'Select a tool' });

const country: ToolInput = {
  key: 'gl',
  types: ['string'],
  required: false,
  description: 'The country to search from, by its two-letter code',
  example: 'us'
};

/** Serper's tools: one for each kind of result it searches Google for. */
export const tools: Record<
  z.infer<typeof tool>,
  { name: string; inputs: ToolInput[] }
> = {
  search: {
    name: 'Search Google',
    inputs: [
      {
        key: 'q',
        types: ['string'],
        required: true,
        description: 'What to search for',
        example: 'Acme pricing'
      },
      country
    ]
  },
  news: {
    name: 'Search Google News',
    inputs: [
      {
        key: 'q',
        types: ['string'],
        required: true,
        description: 'What to find news about',
        example: 'Acme funding'
      },
      country
    ]
  },
  places: {
    name: 'Find a place on Google',
    inputs: [
      {
        key: 'q',
        types: ['string'],
        required: true,
        description: "The place's name, with its city if it has many",
        example: 'Acme Berlin'
      },
      country
    ]
  }
};

export const serper = z.object({
  integration: uuid(
    'The Serper account, by its ID from integration_list',
    'Select a Serper account'
  ),
  tool: tool.describe(
    "What to search Google for: search (web pages), news (articles) or places (the best match's address, phone and website). Each takes q, and can take gl"
  ),
  content
});

export type Serper = z.infer<typeof serper>;
