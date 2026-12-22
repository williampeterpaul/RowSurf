import {
  BeforeCapture,
  DragDropContext,
  Draggable,
  Droppable,
  DropResult
} from '@hello-pangea/dnd';
import { Menu } from '@mantine/core';
import { useLocalStorage } from '@mantine/hooks';
import {
  IconCopy,
  IconFolder,
  IconFolderMinus,
  IconFolderOpen,
  IconPencil,
  IconTable,
  IconTrash
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { FunctionComponent, useContext, useState } from 'react';
import { useLocation, useRoute } from 'wouter';

import type Folder from '@/shared/entities/folder';
import NameInput from '@/renderer/components/name-input';
import RowMenu from '@/renderer/components/row-menu';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';

import { folderTree, type Placement, type TreeRow } from './folder-tree';
import NavItem from './item';

const NavTables: FunctionComponent<{
  compact: boolean;
  onNavigate?: () => void;
}> = ({ compact, onNavigate }) => {
  const workspaces = useContext(WorkspacesContext);

  const tablesKey = trpc.table.list.queryKey({ workspace: workspaces.id });
  const [, navigate] = useLocation();
  const [, params] = useRoute<{ table: string }>('/tables/:table');
  const [foldersCollapsed, setFoldersCollapsed] = useLocalStorage<string[]>({
    key: 'nav:folders',
    defaultValue: []
  });
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const updateTable = useMutation(trpc.table.update.mutationOptions());
  const duplicateTable = useMutation(
    trpc.table.duplicate.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({ queryKey: tablesKey });
        navigate(`/tables/${id}`);
      }
    })
  );
  const removeTable = useMutation(trpc.table.remove.mutationOptions());
  const moveFolders = useMutation(
    trpc.folder.move.mutationOptions({
      onMutate: async (input) => {
        await queryClient.cancelQueries({ queryKey: tablesKey });

        const snapshot = queryClient.getQueryData(tablesKey);

        if (snapshot)
          queryClient.setQueryData(
            tablesKey,
            snapshot.map((table) => {
              const item = input.tables.find(({ id }) => id === table.id);

              return item
                ? {
                    ...table,
                    position: item.position,
                    folder: input.folders.find(
                      ({ id }) => id === item.folder
                    ) as Folder
                  }
                : table;
            })
          );

        return snapshot;
      },
      onError: (_error, _variables, snapshot) => {
        if (snapshot) queryClient.setQueryData(tablesKey, snapshot);
      }
    })
  );

  const [placement, setPlacement] =
    useState<Pick<Placement, 'parent' | 'canCombine'>>();
  const [renameId, setRenameId] = useState<string>();

  const list = [...(tables.data ?? [])].sort((a, b) => a.position - b.position);
  const tree = folderTree.build(list);
  const rows = folderTree.flatten(tree, foldersCollapsed);

  const save = (order: TreeRow[]) =>
    moveFolders.mutate({
      workspace: workspaces.id,
      ...folderTree.payload(order)
    });

  const toggle = (id: string) =>
    setFoldersCollapsed((items) =>
      items.includes(id) ? items.filter((item) => item !== id) : [...items, id]
    );

  const rename = ({ id, tables }: TreeRow, name: string) => {
    if (tables)
      save(
        tree.map((entry) =>
          entry.id === id && entry.tables ? { ...entry, name } : entry
        )
      );
    else updateTable.mutate({ workspace: workspaces.id, id, name });
  };

  const ungroup = (row: TreeRow) =>
    save(
      tree.flatMap((entry) =>
        entry.id === row.id && entry.tables
          ? entry.tables.map((id) => ({ id }))
          : [entry]
      )
    );

  const onDragCapture = ({ draggableId }: BeforeCapture) => {
    const index = rows.findIndex(({ id }) => id === draggableId);

    setPlacement(folderTree.place(rows, draggableId, index, undefined));

    const row = rows[index];
    if (row?.tables && row.open) toggle(draggableId);
  };

  const onDragEnd = ({
    draggableId,
    source,
    destination,
    combine
  }: DropResult) => {
    const { index } = destination ?? source;
    const placementNext = folderTree.place(
      rows,
      draggableId,
      index,
      combine?.draggableId
    );

    if (!placementNext.target && index === source.index) return;

    const { order, folderId } = folderTree.reorder(
      tree,
      list,
      draggableId,
      placementNext
    );

    if (folderId) setRenameId(folderId);

    save(order);
  };

  return (
    <DragDropContext
      onBeforeCapture={onDragCapture}
      onDragUpdate={({ draggableId, source, destination, combine }) =>
        setPlacement(
          folderTree.place(
            rows,
            draggableId,
            (destination ?? source).index,
            combine?.draggableId
          )
        )
      }
      onDragEnd={onDragEnd}
    >
      <Droppable
        droppableId='tables'
        isCombineEnabled={!!placement?.canCombine}
      >
        {(droppable) => (
          <div
            ref={droppable.innerRef}
            {...droppable.droppableProps}
            className='-mb-0.5'
          >
            {rows.map((row, index) => {
              const name =
                row.name ?? list.find(({ id }) => id === row.id)?.name ?? '';
              const input = { workspace: workspaces.id, id: row.id };
              const Icon = !row.tables
                ? IconTable
                : row.open
                ? IconFolderOpen
                : IconFolder;
              const items = (
                <>
                  {!compact && (
                    <Menu.Item
                      leftSection={<IconPencil size={14} />}
                      onClick={() => setRenameId(row.id)}
                    >
                      Rename
                    </Menu.Item>
                  )}
                  {row.tables ? (
                    <Menu.Item
                      leftSection={<IconFolderMinus size={14} />}
                      onClick={() => ungroup(row)}
                    >
                      Ungroup
                    </Menu.Item>
                  ) : (
                    <>
                      <Menu.Item
                        leftSection={<IconCopy size={14} />}
                        onClick={() => duplicateTable.mutate(input)}
                      >
                        Duplicate
                      </Menu.Item>
                      <Menu.Item
                        color='red'
                        leftSection={<IconTrash size={14} />}
                        onClick={() => removeTable.mutate(input)}
                      >
                        Delete
                      </Menu.Item>
                    </>
                  )}
                </>
              );
              const action = (
                <RowMenu nested position='right-start'>
                  {items}
                </RowMenu>
              );

              return (
                <Draggable
                  key={row.id}
                  draggableId={row.id}
                  index={index}
                  isDragDisabled={compact || row.id === renameId}
                  disableInteractiveElementBlocking
                >
                  {(draggable, snapshot) => (
                    <Menu position='bottom-start' width={160}>
                      <Menu.ContextMenu disabled={row.id === renameId}>
                        <div
                          ref={draggable.innerRef}
                          {...draggable.draggableProps}
                          {...draggable.dragHandleProps}
                          // Dragging cancels mousedown, so the row takes focus itself,
                          // which blurs and so saves a cell or name being edited.
                          onMouseDown={(e) =>
                            e.defaultPrevented &&
                            e.currentTarget.focus({ preventScroll: true })
                          }
                          style={{
                            ...draggable.draggableProps.style,
                            ...(rows.find(
                              ({ id }) => id === snapshot.combineWith
                            )?.open && { opacity: undefined }),
                            ...(snapshot.combineWith &&
                              snapshot.isDropAnimating && {
                                transitionDuration: '0.001s'
                              })
                          }}
                          className={clsx(
                            'mb-0.5 rounded-md data-expanded:bg-hover',
                            (snapshot.isDragging
                              ? placement?.parent
                              : row.parent) && 'pl-4 collapsed:pl-0',
                            snapshot.isDragging && 'bg-surface',
                            snapshot.combineTargetFor && !row.open && 'bg-hover'
                          )}
                        >
                          {row.id === renameId ? (
                            <NameInput
                              variant='unstyled'
                              leftSection={<Icon size={16} />}
                              leftSectionWidth={32}
                              autoFocus
                              maxLength={200}
                              value={name}
                              onSave={(name) => rename(row, name)}
                              onBlur={() => setRenameId(undefined)}
                            />
                          ) : row.tables ? (
                            <NavItem
                              icon={Icon}
                              label={name}
                              active={
                                !row.open &&
                                !!params?.table &&
                                row.tables.includes(params.table)
                              }
                              compact={compact}
                              onClick={() => toggle(row.id)}
                              action={action}
                            />
                          ) : (
                            <NavItem
                              icon={Icon}
                              label={name}
                              href={`/tables/${row.id}`}
                              active={params?.table === row.id}
                              compact={compact}
                              onClick={onNavigate}
                              action={action}
                            />
                          )}
                        </div>
                      </Menu.ContextMenu>
                      <Menu.Dropdown>{items}</Menu.Dropdown>
                    </Menu>
                  )}
                </Draggable>
              );
            })}
            {droppable.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
};

export default NavTables;
