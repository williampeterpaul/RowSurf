import { FunctionComponent, ReactNode, useContext } from 'react';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useLocation } from 'wouter';

import { analytics } from '@/renderer/analytics';
import { IntegrationsProvider } from '@/renderer/context/integrations';
import { RowsContext, RowsProvider } from '@/renderer/context/rows';
import {
  WorkspacesContext,
  WorkspacesProvider
} from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';

// Fetches again what the workspace's writes change, wherever they come from, opens the tables its agents show, and sends the tools they execute as usage data, which only the window knows is on.
const WorkspaceChanges: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);
  const rows = useContext(RowsContext);

  const [, navigate] = useLocation();

  useSubscription(
    trpc.workspace.changes.subscriptionOptions(
      { workspace: workspaces.id },
      {
        onData: ({ topic, data }) => {
          if (topic === 'tool') return analytics.capture('tool_executed', data);
          if (topic === 'window') {
            const { table, ...filters } = data;

            return navigate(`/tables/${table}?${new URLSearchParams(filters)}`);
          }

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
