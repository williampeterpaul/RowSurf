import {
  FunctionComponent,
  Ref,
  useContext,
  useEffect,
  useImperativeHandle,
  useState
} from 'react';
import { Tooltip } from '@mantine/core';
import type { Rectangle } from '@glideapps/glide-data-grid';

import type { FieldListed } from '@/core/services/fields';
import type { Row } from '@/shared/entities/row';
import Area from '@/renderer/components/area';
import { RowsContext } from '@/renderer/context/rows';
import { ui } from '@/renderer/partials/sections/table/fields/editors';

/** A cell under the pointer, and where it is in the window. */
export type CellTarget = {
  field: FieldListed;
  row: Row;
  bounds: Rectangle;
};

/**
 * What a cell under the pointer says of its value: why its run failed or was skipped, that it's out of date,
 * or what the run's metadata adds. It's its own component, so the grid doesn't draw again as the pointer moves.
 */
export const CellTooltip: FunctionComponent<{
  ref: Ref<(target?: CellTarget) => void>;
}> = ({ ref }) => {
  const rows = useContext(RowsContext);

  const [target, setTarget] = useState<CellTarget>();
  const [metadata, setMetadata] = useState<string>();

  const entry = target?.row.cells.find(
    ({ field }) => field === target.field.id
  );
  const label =
    entry?.state === 'error'
      ? entry.error ?? undefined
      : entry?.state === 'skipped'
      ? "Its condition wasn't met"
      : entry?.state === 'stale' && entry.value != null && entry.value !== ''
      ? 'Its inputs changed since it ran.'
      : metadata;

  useImperativeHandle(ref, () => setTarget, []);

  // Only a run leaves metadata, which can say why it found nothing; it's read as the pointer comes to the cell.
  useEffect(() => {
    setMetadata(undefined);
    if (!target?.field.runnable || entry?.state !== 'done') return;

    const { field, row } = target;
    let active = true;

    rows
      .metadata(row.item.id, field.id)
      .then(
        (data) =>
          active && setMetadata(ui[field.type].tooltip(data, field.control))
      );

    return () => {
      active = false;
    };
  }, [target]);

  if (!target || !label) return null;

  return (
    <Tooltip
      label={label}
      opened
      multiline
      maw={260}
      className='whitespace-pre-wrap wrap-break-word'
    >
      <Area bounds={target.bounds} />
    </Tooltip>
  );
};
