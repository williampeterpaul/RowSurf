import { z } from 'zod';

const contact = z.object({ id: z.string(), new: z.boolean().catch(false) });

const upsert = z.object({
  results: z.array(contact).default([]),
  errors: z.array(z.object({ message: z.string() })).default([])
});

const list = z
  .object({ listId: z.coerce.string(), name: z.string() })
  .transform(({ listId, name }) => ({ id: listId, name }));

const lists = z.object({
  lists: z.array(list).default([]),
  hasMore: z.boolean().catch(false),
  offset: z.number().catch(0)
});

export const schema = { upsert, lists };

export type Contact = z.infer<typeof contact>;
export type List = z.infer<typeof list>;
