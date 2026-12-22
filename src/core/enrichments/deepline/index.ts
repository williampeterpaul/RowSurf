import { enrichments, type Handler } from '@/core/enrichments';
import { keys } from '@/core/keys';
import { DeeplineApi } from '@/core/vendors/deepline/api';

import type { Deepline } from '@/shared/enrichments/deepline/schema';

/** Executes a tool for the row: its provider's response. */
const handle: Handler<Deepline> = async (
  db,
  { integration: id, tool: toolId },
  content
) => {
  const api = new DeeplineApi(keys.integration(db, id, 'Deepline'));
  const tool = await api.catalog.get(toolId);

  const { toolResponse } = await api.execute(
    toolId,
    enrichments.values(tool.inputs, content)
  );

  return { value: enrichments.response(toolResponse.rawV2) };
};

export const deepline = { capacity: DeeplineApi.capacity, handle };
