import { FunctionComponent, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Redirect, useParams } from 'wouter';

import { FieldsProvider } from '@/renderer/context/fields';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import Items from '@/renderer/partials/sections/portal/items';
import { trpc } from '@/renderer/trpc';

/** A table: its columns and its rows. */
const Page: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const { table: id } = useParams<{ table: string }>();
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );

  const table = tables.data?.find((item) => item.id === id);

  if (!tables.data) return null;
  // A table deleted, here or by an agent, opens the workspace, which opens another or offers to make one.
  if (!table) return <Redirect to='/' replace />;

  return (
    <FieldsProvider table={table}>
      <Items table={table}>
        <title>{`${table.name} - RowSurf`}</title>
      </Items>
    </FieldsProvider>
  );
};

export default Page;
