import {
  FunctionComponent,
  ReactElement,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { Box } from '@mantine/core';
import { useDebouncedValue, useLocalStorage } from '@mantine/hooks';
import clsx from 'clsx';

import type Table from '@/shared/entities/table';
import { FieldsContext } from '@/renderer/context/fields';
import { RowsContext } from '@/renderer/context/rows';
import { useQueryParams } from '@/renderer/hooks/use-query-params';
import { systemColumns } from '@/renderer/partials/sections/portal/columns';
import RowsGrid from '@/renderer/partials/sections/portal/rows';
import Toolbar from '@/renderer/partials/sections/portal/toolbar';
import { sort } from '@/shared/query/sort';
import { columns } from '@/shared/registries/filters/columns';

const defaults = {
  query: '',
  sort: sort.default,
  rules: ''
};

type Props = {
  table: Table;
  children?: ReactElement;
};

/** A table's rows, with the toolbar that narrows them. */
const Items: FunctionComponent<Props> = ({ table, children }) => {
  const fields = useContext(FieldsContext);
  const rows = useContext(RowsContext);

  const [visibility, setVisibility] = useLocalStorage<Record<string, boolean>>({
    key: 'columns:visible',
    defaultValue: {}
  });
  const [widths, setWidths] = useLocalStorage<Record<string, number>>({
    key: 'columns:widths',
    defaultValue: {}
  });
  const [params, update] = useQueryParams(defaults);

  const [selection, setSelection] = useState(new Set<string>());
  const [search, setSearch] = useState(params.query);
  const [queryUrl, setQueryUrl] = useState(params.query);
  const [searchTerm] = useDebouncedValue(search, 300);

  const fieldsRef = useRef(fields.list);

  const columnsHidden = useMemo(
    () => [
      ...Object.keys(visibility).filter((id) => !visibility[id]),
      ...systemColumns.defaultHidden.filter(
        (id) => visibility[id] === undefined
      )
    ],
    [visibility]
  );
  const columnMembers = useMemo(
    () => columns.members(fields.list),
    [fields.list]
  );
  const columnOptions = systemColumns.options(fields.list);
  const { query, sort: order, rules } = params;
  const setRows = rows.parameters.set;
  // Between tables the last one's rows stay until the next one's arrive. With none held, as on opening the first, the grid waits hidden rather than draw loading rows it replaces at once.
  const gridHidden = !rows.result.table;

  // The columns change with the rows shown, so one table's never show over another's.
  if (!fields.pending && rows.result.table === table.id)
    fieldsRef.current = fields.list;

  // The rows follow each keystroke, and the address the search once typing pauses. A search the
  // address takes otherwise, as on going back, replaces the one typed.
  if (query !== queryUrl) {
    setQueryUrl(query);
    setSearch(query);
  }

  useEffect(() => {
    if (searchTerm !== query) update({ query: searchTerm });
  }, [searchTerm]);

  useEffect(() => {
    if (fields.pending) return;

    setRows({
      query: search || undefined,
      sort: order,
      table: table.id,
      rules: rules || undefined
    });
  }, [fields.pending, table.id, search, order, rules, setRows]);

  useEffect(() => () => rows.reset(), [rows.reset]);

  return (
    <Box component='main' className='relative flex-1 flex flex-col min-h-full'>
      <Box
        bg='var(--mantine-color-body)'
        className='sticky top-0 z-10 flex min-h-10 items-center border-b border-border p-1.5'
      >
        <Toolbar
          table={table}
          columns={columnMembers}
          options={columnOptions}
          hidden={columnsHidden}
          filters={params}
          search={search}
          onSearch={setSearch}
          update={update}
          hide={(ids) =>
            setVisibility({
              ...visibility,
              ...Object.fromEntries(
                columnOptions
                  .filter(
                    ({ value }) =>
                      ids.includes(value) !== columnsHidden.includes(value)
                  )
                  .map(({ value }) => [value, !ids.includes(value)])
              )
            })
          }
        />
      </Box>
      <div className={clsx('flex flex-1 flex-col', gridHidden && 'invisible')}>
        {children}

        <RowsGrid
          table={table.id}
          fields={fieldsRef.current}
          hidden={columnsHidden}
          widths={widths}
          selection={selection}
          onSelect={setSelection}
          onResize={(patch) => setWidths({ ...widths, ...patch })}
        />
      </div>
    </Box>
  );
};

export default Items;
