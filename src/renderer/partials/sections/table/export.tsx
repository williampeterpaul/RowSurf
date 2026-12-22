import { FunctionComponent, useContext, useState } from 'react';
import { IconDownload } from '@tabler/icons-react';

import { analytics } from '@/renderer/analytics';
import { notify } from '@/renderer/components/notify';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { FieldsContext } from '@/renderer/context/fields';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { systemColumns } from '@/renderer/partials/sections/portal/columns';
import { client } from '@/renderer/trpc';

/** Saves the given rows, or every row the grid's filters pick out, as a CSV named for the table, of its columns and then the row's own. */
export const useExport = (): ((items?: string[]) => Promise<unknown>) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);
  const rows = useContext(RowsContext);

  return (items?: string[]) =>
    client.row.export
      .query({
        workspace: workspaces.id,
        where: { ...rows.parameters.value, table: fields.table.id },
        items,
        columns: [
          ...fields.list.map(({ id }) => `field-${id}`),
          ...systemColumns.list.map(({ id }) => id)
        ]
      })
      .then((text) => {
        const link = document.createElement('a');

        link.href = URL.createObjectURL(
          new Blob([text], { type: 'text/csv;charset=utf-8' })
        );
        link.download = `${fields.table.name}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
        analytics.capture('table_exported');
      })
      .catch(notify.error);
};

const Export: FunctionComponent = () => {
  const exportRows = useExport();

  const [busy, setBusy] = useState(false);

  return (
    <ToolbarButton
      leftSection={<IconDownload size={14} />}
      loading={busy}
      onClick={() => {
        setBusy(true);
        exportRows().finally(() => setBusy(false));
      }}
    >
      Export
    </ToolbarButton>
  );
};

export default Export;
