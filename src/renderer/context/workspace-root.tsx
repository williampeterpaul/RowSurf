import { FunctionComponent, ReactNode, useContext } from 'react';
import { useSubscription } from '@trpc/tanstack-react-query';

import { analytics } from '@/renderer/analytics';
import { IntegrationsProvider } from '@/renderer/context/integrations';
import { RowsContext, RowsProvider } from '@/renderer/context/rows';
import {
  WorkspacesContext,
  WorkspacesProvider
} from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';

// Fetches again what the workspace's writes change, wherever they come from, and sends the tools its agents execute as usage data, which only the window knows is on.
const WorkspaceChanges: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  useSubscription(
    trpc.workspace.changes.subscriptionOptions(
      { workspace: workspaces.id },
      {
        onData: ({ topic, data }) => {
          if (topic === 'tool') return analytics.capture('tool_executed', data);

          void queryClient.invalidateQueries(trpc[topic].pathFilter());
          // A column or context entry changing can leave a whole column stale, which the core sends
          // no cell of.
          if (topic === 'field' || topic === 'context') rows.refresh();
        }
      }
    )
  );

  return null;
};

/** Contexts and live workspace updates for a workspace route. */
export function WorkspaceRoot({ children }: { children: ReactNode }) {
  return (
    <WorkspacesProvider>
      <IntegrationsProvider>
        <RowsProvider>
          <WorkspaceChanges />
          {children}
        </RowsProvider>
      </IntegrationsProvider>
    </WorkspacesProvider>
  );
}
