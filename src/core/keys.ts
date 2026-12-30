import { and, eq } from 'drizzle-orm';

import type { Database } from '@/core/database';
import { cipher } from '@/core/database/lib/cipher';
import {
  integration as table,
  type default as Integration
} from '@/shared/entities/integration';
import { BadRequest, NotFound } from '@/core/errors';

/** The integration with its secrets, refused once what they were encrypted with is gone. */
const decode = (row: typeof table.$inferSelect): Integration => {
  try {
    return {
      ...row,
      token: row.token && cipher.decrypt(row.token),
      headers: row.headers && JSON.parse(cipher.decrypt(row.headers))
    };
  } catch {
    throw new BadRequest(
      `RowSurf can't read the saved key for ${row.name}. Enter it again in Settings > Integrations`
    );
  }
};

export const keys = {
  /** The integration with the provider, secrets included, marked as used now. */
  integration: (
    db: Database,
    id: Integration['id'],
    provider: string
  ): Integration => {
    const row = db
      .select()
      .from(table)
      .where(and(eq(table.id, id), eq(table.provider, provider)))
      .get();

    if (!row) throw new NotFound('Integration', id);

    db.update(table)
      .set({ accessedAt: new Date(), errorMessage: null })
      .where(eq(table.id, row.id))
      .run();

    return decode(row);
  },
  /** The app's key for the provider, secrets included, marked as used now; refused while there is none to call with. */
  provider: (
    db: Database,
    provider: 'OpenAI' | 'Claude' | 'xAI' | 'Gemini' | 'TypeSafe'
  ): Integration & { token: string } => {
    const row = db
      .select()
      .from(table)
      .where(eq(table.provider, provider))
      .get();

    const entity = row && decode(row);

    if (!entity?.token)
      throw new BadRequest(
        `Add your ${provider} key in Settings > Integrations`
      );

    db.update(table)
      .set({ accessedAt: new Date() })
      .where(eq(table.id, entity.id))
      .run();

    return { ...entity, token: entity.token };
  },
  /** The limits a column's calls keep to: those of the integration its settings pick, or else of the app's key for the provider. */
  limits: (
    db: Database,
    provider: string,
    id?: Integration['id']
  ): Pick<Integration, 'id' | 'limits'> | null =>
    db
      .select({ id: table.id, limits: table.limits })
      .from(table)
      .where(
        and(id ? eq(table.id, id) : undefined, eq(table.provider, provider))
      )
      .get() ?? null
};
