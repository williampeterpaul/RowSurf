import { z } from 'zod';

/** A query for Google: `q` as typed and `gl` the country to search from, by its two-letter code. */
export type Query = { q: string; gl?: string };

const result = z.object({
  title: z.string(),
  link: z.string(),
  snippet: z.string().optional(),
  date: z.string().optional()
});

/** A search's response: its results, after any answer or summary Google shows above them. */
const search = z.object({
  answerBox: z
    .object({
      title: z.string().optional(),
      link: z.string().optional(),
      answer: z.string().optional(),
      snippet: z.string().optional()
    })
    .optional(),
  knowledgeGraph: z
    .object({
      title: z.string().optional(),
      type: z.string().optional(),
      website: z.string().optional(),
      description: z.string().optional(),
      attributes: z.record(z.string(), z.string()).optional()
    })
    .optional(),
  organic: z.array(result).default([])
});

/** A news search's response: its articles. */
const news = z.object({
  news: z.array(result.extend({ source: z.string().optional() })).default([])
});

/** A place search's response: its places, best match first. */
const places = z.object({
  places: z
    .array(
      z.object({
        title: z.string(),
        address: z.string().optional(),
        phoneNumber: z.string().optional(),
        website: z.string().optional(),
        category: z.string().optional(),
        rating: z.number().optional(),
        ratingCount: z.number().optional()
      })
    )
    .default([])
});

export const schema = { search, news, places };

export type Search = z.infer<typeof search>;

export type News = z.infer<typeof news>;

export type Places = z.infer<typeof places>;
