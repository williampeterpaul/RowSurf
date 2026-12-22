import { FunctionComponent, useContext } from 'react';
import { Menu } from '@mantine/core';
import {
  IconBolt,
  IconCheck,
  IconPlayerPlay,
  IconRefresh
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';

import type Field from '@/shared/entities/field';
import type { Rows } from '@/core/services/runs';
import { confirm } from '@/renderer/components/confirm';
import { notify } from '@/renderer/components/notify';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { trpc } from '@/renderer/trpc';
import { selection } from '@/shared/selection';
import { omit } from '@/shared/util';

/** A menu's items running a column on its first few rows, to try it before them all. */
export const SampleRunItems: FunctionComponent<{
  disabled?: boolean;
  onRun: (take: number) => unknown;
}> = ({ disabled, onRun }) => (
  <>
    {[1, 10, 100].map((take) => (
      <Menu.Item
        key={take}
        leftSection={<IconPlayerPlay size={14} />}
        disabled={disabled}
        onClick={() => onRun(take)}
      >
        {take === 1 ? 'Run first row' : `Run first ${take} rows`}
      </Menu.Item>
    ))}
  </>
);

/** Runs `onConfirm`, once the user agrees to when there are many rows. */
export const confirmRun = (
  field: Pick<Field, 'name'>,
  rows: number,
  onConfirm: () => unknown
): void => {
  if (rows <= selection.confirm) onConfirm();
  else
    confirm.open({
      title: `Run ${field.name} on ${rows.toLocaleString()} rows?`,
      description: 'Each row is run on its own.',
      label: 'Run',
      onConfirm
    });
};

/** A runnable column's menu items: its first rows, what is waiting, everything, and running on new rows. */
export const RunItems: FunctionComponent<{
  field: Pick<Field, 'id' | 'name'>;
  auto: boolean;
  onRun: (rows: Rows) => unknown;
  onAuto: () => unknown;
}> = ({ field, auto, onRun, onAuto }) => {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  const counts = useQuery(
    trpc.field.counts.queryOptions({
      workspace: workspaces.id,
      id: field.id,
      where: omit(rows.parameters.value ?? {}, 'sort')
    })
  );

  const data = counts.data;
  const countIncomplete = data ? data.empty + data.stale + data.error : 0;
  const total = data
    ? countIncomplete + data.done + data.skipped + data.queued
    : 0;

  const run = (count: number, force: boolean) =>
    confirmRun(field, count, () => onRun({ force }));

  return (
    <>
      <SampleRunItems
        disabled={!rows.count}
        onRun={(take) =>
          rows
            .items(take)
            .then((items) => onRun({ items, force: true }))
            .catch(notify.error)
        }
      />
      <Menu.Divider />
      <Menu.Item
        leftSection={<IconPlayerPlay size={14} />}
        disabled={!countIncomplete}
        onClick={() => run(countIncomplete, false)}
      >
        Run empty and stale ({countIncomplete.toLocaleString()})
      </Menu.Item>
      <Menu.Item
        leftSection={<IconBolt size={14} />}
        disabled={!total}
        onClick={() => run(total, true)}
      >
        Run all ({total.toLocaleString()})
      </Menu.Item>
      <Menu.Divider />
      <Menu.Item
        leftSection={<IconRefresh size={14} />}
        rightSection={auto && <IconCheck size={14} />}
        onClick={() => onAuto()}
      >
        Auto run on new rows
      </Menu.Item>
    </>
  );
};
