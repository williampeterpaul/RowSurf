import {
  APIError,
  TypeSafeClient,
  type EntryType,
  type Questions,
  type SystemOneResult
} from '@typesafe-ai/sdk';

import type { Database } from '@/core/database';
import type Integration from '@/shared/entities/integration';
import { HttpError } from '@/core/request';
import { keys } from '@/core/keys';
import { Provider, type Capacity } from '@/core/rates/provider';
import { estimate } from '@/core/rates/tokens';

export { noul, choice, score } from '@typesafe-ai/sdk';

const client = (key: Pick<Integration, 'token'>) =>
  new TypeSafeClient({
    apiKey: key.token ?? undefined,
    retry: { maxRetries: 0 }
  });

class TypesafeApi extends Provider {
  readonly capacity: Capacity = {
    name: 'typesafe',
    concurrent: 30,
    limits: []
  };

  /** Throws unless TypeSafe takes the key. */
  test = (key: Pick<Integration, 'token'>) =>
    client(key)
      .models.list()
      .catch((error) => {
        throw error instanceof APIError
          ? new HttpError(error.status, error.message)
          : error;
      });

  query = async <Q extends Questions>(
    db: Database,
    state: NonNullable<EntryType>,
    questions: Q,
    model = 'jev-1.13.0'
  ): Promise<SystemOneResult<Q>['answers']> => {
    const key = keys.provider(db, 'TypeSafe');

    const result = await this.run(
      { tokens: estimate([JSON.stringify({ state, questions })]) },
      () => client(key).systemOne({ state, questions, model }),
      {
        key,
        meter: (result) => ({
          inputTokens: result.usage.input_tokens ?? undefined,
          outputTokens: result.usage.output_tokens ?? undefined
        })
      }
    );

    return result.answers;
  };
}

export const typesafeApi = new TypesafeApi();
