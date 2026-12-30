import type { ListOpts } from '@/core/query/rows';
import type Item from '@/shared/entities/item';
import type Workspace from '@/shared/entities/workspace';

type State = { filters: Map<Workspace['id'], ListOpts>; items: Item['id'][] };

/** What the window shows, for the agents' window_get: the table last open in each workspace with its filters, and the rows picked. */
export const window: State = { filters: new Map(), items: [] };
