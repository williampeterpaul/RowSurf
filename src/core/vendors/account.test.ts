import { describe, expect, it } from 'vitest';

import { HttpError } from '@/core/request';

import { mapError } from './account';

describe('mapError', () => {
  it("turns an account's failure into a bad request naming its provider", () => {
    expect(() =>
      mapError('Instantly')(new HttpError(401, 'Invalid API key'))
    ).toThrow(
      expect.objectContaining({
        code: 'BAD_REQUEST',
        message: 'Instantly: Invalid API key'
      })
    );
  });

  it('lets a rate limit, or anything not from the API, through to be retried', () => {
    const rateLimit = new HttpError(429, 'Slow down', 5);
    expect(() => mapError('Instantly')(rateLimit)).toThrow(rateLimit);

    const error = new Error('socket hang up');
    expect(() => mapError('Instantly')(error)).toThrow(error);
  });
});
