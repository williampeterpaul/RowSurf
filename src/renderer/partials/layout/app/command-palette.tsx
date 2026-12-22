import { FunctionComponent, useContext, useEffect } from 'react';
import { IconPlaylistAdd, IconPlug, IconTable } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'wouter';

import SpotlightPicker from '@/renderer/components/spotlight-picker';
import { IntegrationsContext } from '@/renderer/context/integrations';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { useCreateTable } from '@/renderer/hooks/use-create-table';
import { useSettings } from '@/renderer/hooks/use-settings';
import { settingsTabs } from '@/renderer/partials/sections/settings/modal';
import { trpc } from '@/renderer/trpc';
import type { Menu } from '@/preload';
import { paletteStore } from './palette';

declare global {
  interface Window {
    menu?: Menu;
  }
}

const CommandPalette: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);
  const integrations = useContext(IntegrationsContext);

  const [, navigate] = useLocation();
  const settings = useSettings();
  const tables = useQuery(
    trpc.table.list.queryOptions({ workspace: workspaces.id })
  );
  const createTable = useCreateTable({ navigate: true });

  // The application menu runs the same commands.
  useEffect(() => window.menu?.on('table', createTable.mutate));
  useEffect(() => window.menu?.on('settings', () => settings.open()));
  useEffect(() =>
    window.menu?.on('updates', () => settings.open('preferences'))
  );

  return (
    <SpotlightPicker
      store={paletteStore}
      shortcut='mod + K'
      tagsToIgnore={[]}
      groups={[
        {
          label: 'Actions',
          actions: [
            {
              id: 'new-table',
              label: 'New table',
              leftSection: <IconPlaylistAdd size={16} />,
              onClick: () => createTable.mutate()
            },
            {
              id: 'connect-integration',
              label: 'Connect integration',
              leftSection: <IconPlug size={16} />,
              onClick: integrations.pick
            }
          ]
        },
        {
          label: 'Settings',
          actions: settingsTabs.map(({ key, label, icon: Icon }) => ({
            id: `settings-${key}`,
            label,
            leftSection: <Icon size={16} />,
            onClick: () => settings.open(key)
          }))
        },
        {
          label: 'Tables',
          actions: (tables.data ?? []).map((table) => ({
            id: `table-${table.id}`,
            label: table.name,
            leftSection: <IconTable size={16} />,
            onClick: () => navigate(`/tables/${table.id}`)
          }))
        }
      ]}
    />
  );
};

export default CommandPalette;
