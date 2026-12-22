import { z } from 'zod';

import { uuid } from '@/shared/schema';
import { content } from '../shared';

export const treg = z.object({
  integration: uuid(
    'The Treg account, by its ID from integration_list',
    'Select a Treg account'
  ),
  tool: z
    .string({ error: 'Select a tool' })
    .describe(
      'The tool to run, by its ID from catalog_search, with its inputs in catalog_get'
    ),
  content
});

export type Treg = z.infer<typeof treg>;
