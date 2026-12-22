import { FunctionComponent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Redirect } from 'wouter';

import { trpc } from '@/renderer/trpc';

/** The first workspace, which the core makes when there is none. */
const Home: FunctionComponent = () => {
  const workspaces = useQuery(trpc.workspace.list.queryOptions());

  const workspace = workspaces.data?.[0];

  return workspace ? <Redirect to={`/app/${workspace.id}`} replace /> : null;
};

export default Home;
