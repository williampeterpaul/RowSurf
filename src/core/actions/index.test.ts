import { describe, expect, it, vi } from 'vitest';

import { HttpError } from '@/core/request';
import { actions } from '.';

const update = vi.fn();
const db = {
  update: () => ({
    set: (values: unknown) => ({ where: () => ({ run: () => update(values) }) })
  })
} as never;

describe('actions', () => {
  it('keeps a failure on the account only when the account is at fault', () => {
    const rethrow = actions.rethrow(db, 'i3');

    expect(() => rethrow(new HttpError(401, 'Invalid API key'))).toThrow(
      'Invalid API key'
    );
    expect(update).toHaveBeenCalledWith({ errorMessage: 'Invalid API key' });

    update.mockReset();
    for (const status of [400, 422, 429])
      expect(() => rethrow(new HttpError(status))).toThrow(HttpError);
    expect(update).not.toHaveBeenCalled();
  });
});
