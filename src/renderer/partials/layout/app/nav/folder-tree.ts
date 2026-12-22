import { v7 } from 'uuid';

import type Folder from '@/shared/entities/folder';
import type Table from '@/shared/entities/table';

type TableEntry = Table & {
  folder?: Pick<Folder, 'id' | 'name' | 'position'> | null;
};

type FolderRow = {
  id: string;
  name: string;
  position?: number;
  tables: string[];
  parent?: never;
  open?: boolean;
};

type TableRow = {
  id: string;
  name?: never;
  position?: number;
  tables?: never;
  parent?: string;
  open?: boolean;
};

export type TreeRow = FolderRow | TableRow;

export type Placement = {
  target?: TreeRow;
  rowBefore?: TreeRow;
  rowAfter?: TreeRow;
  parent: string | false;
  canCombine: boolean;
};

const build = (tables: TableEntry[]): TreeRow[] =>
  tables
    .map(
      ({ id, position, folder }): TreeRow =>
        folder
          ? {
              id: folder.id,
              name: folder.name,
              position: folder.position,
              tables: tables
                .filter((table) => table.folder?.id === folder.id)
                .map((table) => table.id)
            }
          : { id, position }
    )
    .filter(
      ({ id }, index, all) => all.findIndex((row) => row.id === id) === index
    )
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

const flatten = (tree: TreeRow[], exclude: string[]): TreeRow[] =>
  tree.flatMap((row): TreeRow[] =>
    row.tables && !exclude.includes(row.id)
      ? [
          { ...row, open: true },
          ...row.tables.map((id) => ({ id, parent: row.id, open: true }))
        ]
      : [row]
  );

const place = (
  rows: TreeRow[],
  draggableId: string,
  index: number,
  combine: string | undefined
): Placement => {
  const item = rows.find(({ id }) => id === draggableId);
  const entries = rows.filter(({ id }) => id !== draggableId);
  const target = entries.find((row) => row.id === combine && !row.open);
  const rowBefore = entries[index - 1];
  const rowAfter = entries[index];
  const parent =
    !combine &&
    !item?.tables &&
    (rowAfter?.parent ??
      ((rowBefore?.parent ?? rowBefore?.id) === item?.parent && item?.parent));
  const canCombine =
    !item?.tables &&
    (combine ? !!target : !rowBefore?.open && !rowAfter?.open);

  return { target, rowBefore, rowAfter, parent: parent || false, canCombine };
};

const reorder = (
  tree: TreeRow[],
  tables: TableEntry[],
  draggableId: string,
  placement: Placement
): { order: TreeRow[]; folderId?: string } => {
  const { target, rowBefore, rowAfter, parent } = placement;
  const item: TreeRow = tree.find(({ id }) => id === draggableId) ?? {
    id: draggableId
  };
  const entries = tree
    .filter(({ id }) => id !== draggableId)
    .map((entry) =>
      entry.tables
        ? {
            ...entry,
            tables: entry.tables.filter((id) => id !== draggableId)
          }
        : entry
    );

  if (target && !target.tables) {
    const id = v7();
    const [first, second] = [target.id, draggableId].map(
      (table) =>
        tables
          .find((entry) => entry.id === table)
          ?.name.trim()
          .split(/\s+/) ?? []
    );
    const name =
      first
        .flatMap((_, start) =>
          first.map((_, end) => first.slice(start, end + 1).join(' '))
        )
        .map((phrase) =>
          phrase.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
        )
        .filter((phrase) =>
          ` ${second.join(' ')} `
            .toLowerCase()
            .includes(` ${phrase.toLowerCase()} `)
        )
        .sort((a, b) => b.length - a.length)[0] || 'Untitled folder';

    return {
      folderId: id,
      order: entries.map((entry) =>
        entry.id === target.id
          ? { id, name, tables: [target.id, draggableId] }
          : entry
      )
    };
  }

  const folder = target?.id ?? parent;

  if (folder)
    return {
      order: entries.map((entry) => {
        if (entry.id !== folder || !entry.tables) return entry;

        const position = target
          ? 0
          : rowAfter?.parent === folder
          ? entry.tables.indexOf(rowAfter.id)
          : entry.tables.length;

        return {
          ...entry,
          tables: entry.tables.toSpliced(position, 0, draggableId)
        };
      })
    };

  const index =
    entries.findIndex(
      ({ id }) => id === (rowBefore?.parent ?? rowBefore?.id)
    ) + 1;

  return { order: entries.toSpliced(index, 0, item) };
};

const payload = (order: TreeRow[]) => ({
  folders: order.flatMap((row, position) =>
    row.tables?.length ? [{ id: row.id, name: row.name, position }] : []
  ),
  tables: order.flatMap(
    (
      row,
      position
    ): Array<{ id: string; position: number; folder: string | null }> =>
      row.tables
        ? row.tables.map((id, index) => ({
            id,
            position: index,
            folder: row.id
          }))
        : [{ id: row.id, position, folder: null }]
  )
});

export const folderTree = { build, flatten, place, reorder, payload };
