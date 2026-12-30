import '@glideapps/glide-data-grid/dist/index.css';
import {
  Dispatch,
  DragEvent,
  FunctionComponent,
  KeyboardEvent,
  RefObject,
  SetStateAction,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  ActionIcon,
  Checkbox,
  Group,
  Stack,
  Text,
  useComputedColorScheme
} from '@mantine/core';
import {
  useHotkeys,
  useThrottledCallback,
  useWindowEvent
} from '@mantine/hooks';
import { IconPlus } from '@tabler/icons-react';
import {
  CompactSelection,
  DataEditor,
  type DataEditorRef,
  type GridCell,
  type GridSelection,
  type Item,
  type Rectangle
} from '@glideapps/glide-data-grid';
import { useMutation } from '@tanstack/react-query';

import type { Scalar, Value } from '@/shared/entities/cell';
import type { Row } from '@/shared/entities/row';
import type { FieldListed } from '@/core/services/fields';
import { notify } from '@/renderer/components/notify';
import { FieldsContext } from '@/renderer/context/fields';
import { RowsContext } from '@/renderer/context/rows';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useExport } from '@/renderer/partials/sections/table/export';
import {
  cell,
  type Cell
} from '@/renderer/partials/sections/table/fields/cell';
import {
  AddField,
  FieldSettings
} from '@/renderer/partials/sections/table/fields/header';
import { FieldMenu } from '@/renderer/partials/sections/table/fields/menu';
import Import, { useImport } from '@/renderer/partials/sections/table/import';
import { Properties } from '@/renderer/partials/sections/table/properties';
import Selection from '@/renderer/partials/sections/table/selection';
import { client, trpc } from '@/renderer/trpc';
import { clipboard } from '@/shared/fields/clipboard';
import { prompt } from '@/shared/fields/prompt';
import { types } from '@/shared/fields/types';
import { pluralise } from '@/shared/format';
import { sheet } from '@/shared/import/sheet';
import { selection as limits } from '@/shared/selection';

import {
  cellSkeleton,
  gridTheme,
  icons,
  keybindings,
  markers,
  rowHeight,
  type GridTheme
} from './grid-theme';
import { CellTooltip, type CellTarget } from './tooltip';
import { useGridColumns } from './use-grid-columns';

/** A popover opened from the grid: a column's settings or menu from its header, or a cell's properties. */
type Overlay =
  | { type: 'settings' | 'menu'; field: FieldListed; bounds: Rectangle }
  | {
      type: 'properties';
      field: FieldListed;
      item: string;
      value: Value;
      bounds: Rectangle;
    };

type Props = {
  table: string;
  fields: FieldListed[];
  hidden: string[];
  /** Widths the columns were resized to, by id. */
  widths: Record<string, number>;
  /** Rows picked, by item. */
  selection: Set<string>;
  onSelect: Dispatch<SetStateAction<Set<string>>>;
  onResize: (widths: Record<string, number>) => void;
};

const RowsGrid: FunctionComponent<Props> = ({
  table,
  fields: fieldsTable,
  hidden,
  widths,
  selection,
  onSelect,
  onResize
}) => {
  const workspaces = useContext(WorkspacesContext);
  const fields = useContext(FieldsContext);
  const rows = useContext(RowsContext);

  const createRow = useMutation(trpc.row.create.mutationOptions());
  const importFile = useImport();
  const exportRows = useExport();
  const scheme = useComputedColorScheme('light');
  const scheduleRefresh = useThrottledCallback(
    () => setRevision((value) => value + 1),
    250
  );
  const { columns, proposeMove, moveColumn } = useGridColumns({
    table,
    fields: fieldsTable,
    hidden,
    widths
  });

  const [isDragOver, setIsDragOver] = useState(false);
  const [theme, setTheme] = useState<GridTheme>();
  // Changes to rows in view, as Glide builds its table for screen readers again only when getCellContent changes.
  const [revision, setRevision] = useState(0);
  const [overlay, setOverlay] = useState<Overlay>();
  const [current, setCurrent] = useState<GridSelection['current']>();
  // The thousand rows the view starts in, around which rows picked are ticked.
  const [offset, setOffset] = useState(0);
  // Rows picked arriving, which are ticked as they do.
  const [revisionSelection, setRevisionSelection] = useState(0);

  const editor = useRef<DataEditorRef>(null);
  const container = useRef<HTMLDivElement>(null);
  const portal = useRef<HTMLDivElement>(null);
  const tooltip = useRef<(target?: CellTarget) => void>(null);
  const region = useRef({ x: 0, y: 0, width: 0, height: 0, tx: 0, ty: 0 });
  const rowHover = useRef(-1);
  // What was open as the pointer went down, heard at the window, as the press closes a menu before React hears it.
  const overlayOnPress = useRef<Overlay>(undefined);
  // The edit under way, saved to the cell its editor opened on, as a run or an agent can move the rows under it.
  const edit = useRef<(entry: Cell) => void>(null);

  const { ids, final, filters } = rows.result;
  // Ten rows stand in for the first while they load; once they have, a blank one follows the last, to type or paste
  // into, which makes a row.
  const count = final ? ids.length + 1 : ids.length || 10;
  const filterKey = JSON.stringify(filters);
  const isAllSelected =
    selection.size > 0 &&
    selection.size >= Math.min(rows.count ?? Infinity, limits.max);
  // Rows picked are items, and the grid's are indexes, so only rows held near the view are ticked.
  const rowSelection = useMemo(() => {
    const indexes: number[] = [];

    if (selection.size)
      for (
        let index = Math.max(0, offset - 1000);
        index < Math.min(ids.length, offset + 2000);
        index++
      ) {
        const row = rows.at(index);
        if (row && selection.has(row.item.id)) indexes.push(index);
      }

    return CompactSelection.fromArray(indexes);
  }, [selection, rows.result, offset, revisionSelection]);
  const gridSelection = useMemo(
    () => ({
      current,
      columns: CompactSelection.empty(),
      rows: rowSelection
    }),
    [current, rowSelection]
  );
  // New ids or a revision draw every cell again.
  const getCellContent = useCallback(
    ([col, index]: Item): GridCell => {
      const row = rows.at(index);
      const { field, value, width } = columns[col] ?? {};

      // Glide reads the cell under the pointer, which can rest where the table opened next has no column.
      if (!value) return cell.text('');
      if (row) return value(row);
      if (final && index === ids.length)
        return field ? cell.content(field, { cells: [] }) : cell.text('');

      return cellSkeleton(width);
    },
    [columns, rows.result, revision]
  );
  // Copying reads first the rows the store doesn't hold, and copies values where cells read otherwise.
  const getCellsForSelection = useCallback(
    ({ x, y, width, height }: Rectangle) => {
      const cols = columns.slice(x, x + width);
      const cells = (slice: (Row | undefined)[]) =>
        slice.map((row) =>
          cols.map((column) => {
            if (!row) return cellSkeleton(column.width);

            const entry = column.value(row);
            return { ...entry, copyData: prompt.format(entry.data.value) };
          })
        );
      const items = Array.from({ length: height }, (_, i) => rows.at(y + i));

      return items.every(Boolean)
        ? cells(items)
        : async () => cells(await rows.slice(y, y + height));
    },
    [columns]
  );
  const getRowThemeOverride = useCallback(
    (row: number) => (row === rowHover.current ? theme?.hover : undefined),
    [theme]
  );
  const renderers = useMemo(
    () => (theme ? [cell.renderer(theme.colors)] : []),
    [theme]
  );

  useHotkeys([
    [
      'mod+A',
      (event) => {
        if ((event.target as HTMLElement).closest('[role="dialog"]')) return;

        event.preventDefault();
        rows
          .items(limits.max)
          .then((items) => onSelect(new Set(items)), notify.error);
      },
      { preventDefault: false }
    ],
    [
      'Escape',
      (event) => {
        if ((event.target as HTMLElement).closest('[role="dialog"]')) return;

        onSelect(new Set());
      },
      { preventDefault: false }
    ]
  ]);

  useWindowEvent('pointerdown', () => (overlayOnPress.current = overlay), true);

  useLayoutEffect(() => {
    if (container.current) setTheme(gridTheme(container.current));
  }, [scheme]);

  // Picked under one set of filters, a selection means nothing under another, and the new rows show from the top.
  useEffect(() => {
    onSelect(new Set());
    setCurrent(undefined);
    editor.current?.scrollTo(0, 0, 'vertical');
  }, [filterKey]);

  // A menu left open as another table opens would delete the column it opened from, not the one it's over.
  useEffect(() => setOverlay(undefined), [table]);

  // The agents beside the grid can ask which rows are picked.
  useEffect(() => {
    client.row.select.mutate({ items: [...selection] }).catch(console.error);
  }, [selection]);

  // A row whose values changed is drawn again where it shows, and at most every 250 ms for screen readers; rows picked are ticked as they arrive.
  useEffect(
    () =>
      rows.subscribe((change) => {
        if (change.type !== 'rows') return;

        const rowIds = new Set(change.rows.map(({ id }) => id));
        const { y, height } = region.current;
        const cells: { cell: Item }[] = [];

        for (let index = y; index < y + height; index++) {
          const row = rows.at(index);

          if (row && rowIds.has(row.id))
            columns.forEach((_, col) => cells.push({ cell: [col, index] }));
        }

        if (cells.length) {
          editor.current?.updateCells(cells);
          scheduleRefresh();
        }
        if (change.rows.some(({ item }) => selection.has(item.id)))
          setRevisionSelection((value) => value + 1);
      }),
    [rows.subscribe, columns, selection]
  );

  // Only the rows the grid holds are ticked or unticked, so rows picked but not read stay picked.
  const handleSelectionChange = (value: GridSelection) => {
    setCurrent(value.current);

    if (value.rows.equals(rowSelection)) return;

    const items = new Set(selection);

    for (const index of rowSelection) {
      const row = rows.at(index);
      if (row && !value.rows.hasIndex(index)) items.delete(row.item.id);
    }
    for (const index of value.rows) {
      const row = rows.at(index);
      if (row && !rowSelection.hasIndex(index)) items.add(row.item.id);
    }

    onSelect(items);
  };

  const toggleAll = () =>
    selection.size
      ? onSelect(new Set())
      : rows
          .items(limits.max)
          .then((items) => onSelect(new Set(items)), notify.error);

  // The row under the pointer is tinted, as the page's are.
  const hover = (row: number) => {
    const rowBefore = rowHover.current;

    if (row === rowBefore) return;

    rowHover.current = row;
    editor.current?.updateCells(
      [rowBefore, row]
        .filter((index) => index >= 0)
        .flatMap((index) =>
          [-1, ...columns.keys()].map((col) => ({
            cell: [col, index] as Item
          }))
        )
    );
  };

  // Cmd/Ctrl+Z undoes a value typed in, and with Shift, or Cmd/Ctrl+Y, redoes it; an editor open keeps its own.
  const handleHistoryKey = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();

    if (
      !(event.metaKey || event.ctrlKey) ||
      (key !== 'z' && key !== 'y') ||
      (event.target as HTMLElement).closest(
        'input, textarea, [contenteditable]'
      )
    )
      return;

    event.preventDefault();

    if (key === 'y' || event.shiftKey) fields.redo();
    else fields.undo();
  };

  // Rows made from what's put in the blank row below the last, each by its cells' columns.
  const add = (cells: Record<string, Scalar>[]) =>
    createRow.mutate({ workspace: workspaces.id, id: table, rows: cells });

  // A block repeats to fill the range picked where it fits a whole number of times, as Sheets does, so one cell fills
  // it. It goes into every row it covers, read first where the store doesn't hold them, as one step to undo, and its
  // lines past the last row with anything in them make rows. Each cell is read as its column holds it: a blank clears
  // it, and one it can't hold is left be.
  const paste = ([x, y]: Item, block: readonly (readonly string[])[]) => {
    const widthBlock = Math.max(...block.map((line) => line.length));
    const { width, height } = current?.range ?? {
      width: widthBlock,
      height: block.length
    };
    const values =
      width % widthBlock || height % block.length
        ? block
        : Array.from({ length: height }, (_, i) =>
            Array.from(
              { length: width },
              (_, j) => block[i % block.length][j % widthBlock] ?? ''
            )
          );

    return rows.slice(y, y + values.length).then((slice) => {
      const lines = values.map((line) =>
        line.flatMap((text, j): [string, Scalar][] => {
          const { field } = columns[x + j] ?? {};

          if (!field || !types[field.type].editable) return [];

          const value = clipboard.read(field, text);
          return value === undefined ? [] : [[field.id, value]];
        })
      );
      const additions = lines
        .slice(slice.length)
        .filter((cells) => cells.some(([, value]) => value !== null));

      fields.insert(
        slice.flatMap((row, i) =>
          row ? lines[i].map(([field, value]) => ({ field, row, value })) : []
        )
      );
      if (additions.length)
        add(additions.map((cells) => Object.fromEntries(cells)));
    });
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragOver(false);

    const file = [...event.dataTransfer.files].find((entry) =>
      sheet.pattern.test(entry.name)
    );

    if (file) importFile(file);
    else notify.error('Only CSV, TSV and XLSX files can be imported');
  };

  const close = () => setOverlay(undefined);

  // A click where the open one was opened from leaves it closed.
  const toggle = (entry: Overlay) => {
    const { type, bounds } = overlayOnPress.current ?? {};

    if (
      type !== entry.type ||
      bounds?.x !== entry.bounds.x ||
      bounds.y !== entry.bounds.y
    )
      setOverlay(entry);
  };

  const properties = (
    field: FieldListed,
    row: Row,
    bounds: Rectangle
  ): Overlay => ({
    type: 'properties',
    field,
    item: row.item.id,
    value: cell.content(field, row).data.value,
    bounds
  });

  // The selection bar slides in from below this; unclipped, it scrolls the page.
  return (
    <div
      ref={container}
      className='relative flex-1 overflow-hidden'
      onDragEnter={(event) =>
        event.dataTransfer.types.includes('Files') && setIsDragOver(true)
      }
    >
      <div hidden>
        {Object.entries(icons).map(([name, Icon]) => (
          <Icon key={name} data-sprite={name} size={14} />
        ))}
      </div>
      <div className='absolute inset-0' onKeyDown={handleHistoryKey}>
        {theme && (
          <DataEditor
            ref={editor}
            width='100%'
            height='100%'
            theme={theme.grid}
            headerIcons={theme.sprites}
            customRenderers={renderers}
            columns={columns}
            rows={count}
            rowHeight={rowHeight}
            headerHeight={rowHeight}
            maxColumnWidth={2000}
            smoothScrollX
            smoothScrollY
            fixedShadowX={false}
            fixedShadowY={false}
            rowMarkers={markers}
            rowSelectionMode='multi'
            rowSelectionBlending='mixed'
            rangeSelectionBlending='mixed'
            columnSelect='none'
            cellActivationBehavior='double-click'
            // An editor's outline, drawn just outside its box, lies on the selected cell's ring, a pixel inside the
            // cell's edge, where Glide's would sit two pixels further out.
            editorBloom={[-1, -1]}
            keybindings={keybindings}
            portalElementRef={portal as RefObject<HTMLElement>}
            getCellContent={getCellContent}
            getCellsForSelection={getCellsForSelection}
            getRowThemeOverride={getRowThemeOverride}
            drawHeader={cell.header}
            gridSelection={gridSelection}
            onGridSelectionChange={handleSelectionChange}
            // Scrolled, what the pointer was on has moved, and what opened from it closes.
            onVisibleRegionChanged={(range, tx, ty) => {
              const regionBefore = region.current;

              region.current = { ...range, tx, ty };
              rows.load(range.y, range.y + range.height);
              setOffset(Math.floor(range.y / 1000) * 1000);

              if (
                range.x !== regionBefore.x ||
                range.y !== regionBefore.y ||
                tx !== regionBefore.tx ||
                ty !== regionBefore.ty
              ) {
                close();
                tooltip.current?.();
                hover(-1);
              }
            }}
            onItemHovered={(args) => {
              if (args.kind !== 'cell') {
                hover(-1);
                return tooltip.current?.();
              }

              const [col, index] = args.location;
              const { field } = columns[col] ?? {};
              const row = rows.at(index);

              hover(index);
              tooltip.current?.(
                field && row ? { field, row, bounds: args.bounds } : undefined
              );
            }}
            // Shift+click picks a range, so it opens and runs nothing.
            onCellClicked={(
              [col, index],
              { localEventX, localEventY, bounds, shiftKey }
            ) => {
              const { field } = columns[col] ?? {};
              const row = rows.at(index);

              // Glide only takes focus as another cell is selected, and a popover this click closed had it.
              editor.current?.focus();

              if (!field || !row || shiftKey) return;

              const entry = cell.content(field, row);

              switch (
                cell.hit(entry, localEventX, localEventY, bounds, theme.grid)
              ) {
                case 'run':
                  return fields.run(field, {
                    items: [row.item.id],
                    force: true
                  });
                case 'check':
                  return fields.insert([
                    { field: field.id, row, value: !entry.data.value }
                  ]);
                case 'link':
                  return window.open(entry.data.text, '_blank');
                case 'properties':
                  return toggle(properties(field, row, bounds));
              }
            }}
            onCellActivated={([col, index], { inputType }) => {
              const { field } = columns[col] ?? {};
              const row = rows.at(index);
              const bounds = editor.current?.getBounds(col, index);

              if (!field) return;

              // Text is saved as typed, a number read from what was typed, and a select's option as picked. A value put
              // in the blank row below the last, not a blank (null's typeof is 'object'), makes a row.
              edit.current = ({ data }) => {
                const value =
                  data.input === undefined
                    ? data.value
                    : field.control === 'number'
                    ? clipboard.read(field, data.input)
                    : data.input || null;

                if (value === undefined) return;
                if (row) fields.insert([{ field: field.id, row, value }]);
                else if (typeof value !== 'object')
                  add([{ [field.id]: value }]);
              };

              // Enter opens a cell's properties, as a click does.
              if (
                inputType === 'keyboard' &&
                row &&
                bounds &&
                cell.content(field, row).data.variant === 'properties'
              )
                setOverlay(properties(field, row, bounds));
            }}
            // While no rows are picked, Delete pastes blanks over the cells picked; picked, the rows are deleted. A
            // checkbox ticks from Space or Enter.
            onKeyDown={(event) => {
              const [col, index] = event.location ?? [-1, -1];
              const { field } = columns[col] ?? {};
              const row = rows.at(index);

              if (!field || !row || event.metaKey || event.ctrlKey) return;

              if (
                (event.key === 'Delete' || event.key === 'Backspace') &&
                !selection.size &&
                current
              ) {
                event.cancel();
                event.preventDefault();
                paste([current.range.x, current.range.y], [['']]);
                return;
              }

              const entry = cell.content(field, row);
              const value =
                (event.key === ' ' || event.key === 'Enter') &&
                entry.data.variant === 'check'
                  ? !entry.data.value
                  : undefined;

              if (value === undefined) return;

              event.cancel();
              event.preventDefault();
              if (!entry.readonly)
                fields.insert([{ field: field.id, row, value }]);
            }}
            onCellEdited={(_, entry) => edit.current?.(entry as Cell)}
            // Text copied with a newline at its end has an empty last line, which is no row of its own.
            onPaste={(target, values) => {
              paste(
                target,
                values.at(-1)?.length ? values : values.slice(0, -1)
              );
              return false;
            }}
            // A header's chevron, at its right where Glide places a menu, opens its menu; the rest of it, its settings.
            onHeaderClicked={(col, { bounds, localEventX }) => {
              const { field } = columns[col] ?? {};

              if (field)
                toggle({
                  type: localEventX >= bounds.width - 30 ? 'menu' : 'settings',
                  field,
                  bounds
                });
            }}
            onColumnResize={({ id }, width) => id && onResize({ [id]: width })}
            onColumnProposeMove={proposeMove}
            onColumnMoved={moveColumn}
            rightElement={
              <div className='flex h-8 w-30 items-center bg-surface px-1.5'>
                <AddField>
                  <ActionIcon size='sm' aria-label='Add column'>
                    <IconPlus size={14} />
                  </ActionIcon>
                </AddField>
              </div>
            }
            rightElementProps={{ fill: true }}
          />
        )}
        <div ref={portal} className='fixed top-0 left-0 z-20' />
        <CellTooltip ref={tooltip} />
        <div className='absolute top-0 left-0 z-10 flex h-8 w-10 items-center justify-center'>
          <Checkbox
            checked={isAllSelected}
            indeterminate={!isAllSelected && selection.size > 0}
            onChange={toggleAll}
            aria-label={selection.size ? 'Clear selection' : 'Select all'}
          />
        </div>
        {final && !ids.length && (
          <div className='pointer-events-none absolute inset-0 top-8 flex items-center justify-center'>
            <Stack align='center' gap='xs' className='pointer-events-auto'>
              <Text size='sm' c='dimmed'>
                No rows
              </Text>
              {!filters.query && !filters.rules && <Import />}
            </Stack>
          </div>
        )}
        {overlay?.type === 'settings' && (
          <FieldSettings
            key={overlay.field.id}
            field={overlay.field}
            bounds={overlay.bounds}
            onClose={close}
          />
        )}
        {overlay?.type === 'menu' && (
          <FieldMenu
            key={overlay.field.id}
            field={overlay.field}
            bounds={overlay.bounds}
            onClose={close}
          />
        )}
        {overlay?.type === 'properties' && (
          <Properties
            key={`${overlay.item}:${overlay.field.id}`}
            field={overlay.field}
            value={overlay.value}
            item={overlay.item}
            bounds={overlay.bounds}
            onClose={close}
          />
        )}
      </div>
      {rows.count !== undefined && (
        <Group
          gap='md'
          pos='absolute'
          right={0}
          bottom={0}
          className='z-10 rounded-tl-md border-t border-l border-border bg-surface px-2.5 py-1'
        >
          <Text size='xs' c='dimmed'>
            {rows.count.toLocaleString()} {pluralise(rows.count, 'row')}
          </Text>
          <Text size='xs' c='dimmed'>
            {fieldsTable.length.toLocaleString()}{' '}
            {pluralise(fieldsTable.length, 'column')}
          </Text>
        </Group>
      )}
      <Selection
        table={table}
        items={[...selection]}
        onClear={() => onSelect(new Set())}
        onExport={() => exportRows([...selection])}
      />
      {isDragOver && (
        <div
          className='absolute inset-0 z-20 bg-body p-2'
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={drop}
        >
          <div className='pointer-events-none flex size-full items-center justify-center rounded-md border-2 border-dashed border-primary'>
            <Text size='sm'>Drop CSV or XLSX to import</Text>
          </div>
        </div>
      )}
    </div>
  );
};

export default RowsGrid;
