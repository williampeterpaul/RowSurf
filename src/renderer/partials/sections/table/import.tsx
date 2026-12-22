import { FunctionComponent, useContext } from 'react';
import { Menu } from '@mantine/core';
import { useFileDialog } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconFileTypeCsv,
  IconFileTypeXls,
  IconUpload
} from '@tabler/icons-react';

import { analytics } from '@/renderer/analytics';
import { notify } from '@/renderer/components/notify';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { FieldsContext } from '@/renderer/context/fields';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { client } from '@/renderer/trpc';
import { clipboard } from '@/shared/fields/clipboard';
import { sheet } from '@/shared/import/sheet';

/** Rows per request, as many as one takes. */
const batchSize = 1000;

/** Rows from a CSV, TSV or XLSX file, whose first line names the columns: a typed-into column of the same name, or a new Manual one. */
export const useImport = (): ((file: File) => Promise<void>) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);

  const table = fields.table.id;

  return async (file: File) => {
    const id = `import-${table}`;

    notifications.show({
      id,
      loading: true,
      message: `Importing ${file.name}`,
      autoClose: false
    });

    try {
      const { headers, lines } = await sheet.read(file);
      const columns = await client.field.ensure.mutate({
        workspace: workspaces.id,
        table,
        headers
      });

      let errorCount = 0;

      for (let start = 0; start < lines.length; start += batchSize) {
        const result = await client.row.create.mutate({
          workspace: workspaces.id,
          id: table,
          rows: lines.slice(start, start + batchSize).map((line) =>
            Object.fromEntries(
              columns.flatMap((column, index) => {
                const value = clipboard.read(column, line[index] ?? '');
                return value === undefined ? [] : [[column.id, value]];
              })
            )
          )
        });

        errorCount += result.failures.length;
      }

      notifications.update({
        id,
        loading: false,
        message: errorCount
          ? `Imported ${lines.length.toLocaleString()} rows; ${errorCount.toLocaleString()} values didn't fit their columns`
          : `Imported ${lines.length.toLocaleString()} rows`,
        autoClose: 5000
      });
      analytics.capture('table_imported');
    } catch (error) {
      notifications.hide(id);
      notify.error(error as Error);
    }
  };
};

const Import: FunctionComponent = () => {
  const importFile = useImport();
  const onChange = (files: FileList | null) => {
    if (files?.[0]) importFile(files[0]);
  };
  const csv = useFileDialog({ accept: '.csv,.tsv', multiple: false, onChange });
  const xlsx = useFileDialog({ accept: '.xlsx', multiple: false, onChange });

  return (
    <Menu>
      <Menu.Target>
        <ToolbarButton leftSection={<IconUpload size={14} />}>
          Import
        </ToolbarButton>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<IconFileTypeCsv size={14} />}
          onClick={csv.open}
        >
          CSV
        </Menu.Item>
        <Menu.Item
          leftSection={<IconFileTypeXls size={14} />}
          onClick={xlsx.open}
        >
          XLSX
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
};

export default Import;
