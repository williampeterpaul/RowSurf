import { FunctionComponent } from 'react';
import {
  Button,
  Group,
  SegmentedControl,
  Switch,
  useMantineColorScheme,
  type MantineColorScheme
} from '@mantine/core';

import type { Log } from '@/preload';
import { analytics } from '@/renderer/analytics';
import List from '@/renderer/components/list';
import { useUpdate } from '@/renderer/hooks/use-update';
import Pane from './pane';

declare global {
  interface Window {
    log?: Log;
  }
}

const PreferencesSection: FunctionComponent = () => {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const { version, status, error } = useUpdate();

  return (
    <Pane title='Preferences'>
      <List
        items={[
          {
            label: 'Theme',
            description: 'Light, dark, or matching your system',
            action: (
              <SegmentedControl
                value={colorScheme}
                onChange={(value) =>
                  setColorScheme(value as MantineColorScheme)
                }
                data={[
                  { value: 'auto', label: 'System' },
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' }
                ]}
              />
            )
          },
          {
            label: 'Updates',
            description: {
              idle: `You have version ${version}`,
              checking: 'Checking for a new version…',
              current: `Version ${version} is the latest`,
              downloading: 'Downloading a new version…',
              ready: 'A new version is ready, and installs when you quit',
              failed: `Couldn't update: ${error}`
            }[status],
            action:
              status === 'ready' ? (
                <Button onClick={() => window.update?.install()}>
                  Restart to update
                </Button>
              ) : (
                <Button
                  variant='default'
                  loading={status === 'checking' || status === 'downloading'}
                  onClick={() => window.update?.check()}
                >
                  Check for updates
                </Button>
              )
          },
          {
            label: 'Problems',
            description: 'Errors are kept in a log on this computer',
            action: (
              <Group gap='xs' wrap='nowrap'>
                <Button variant='default' onClick={() => window.log?.show()}>
                  Show log
                </Button>
                <Button
                  variant='default'
                  component='a'
                  href='https://github.com/williampeterpaul/RowSurf/issues/new/choose'
                  target='_blank'
                >
                  Report a problem
                </Button>
              </Group>
            )
          },
          {
            label: 'Usage data',
            description:
              "Helps improve RowSurf. All of it is anonymised, and never includes what's in your tables",
            action: (
              <Switch
                aria-label='Send usage data'
                defaultChecked={!!analytics.get()}
                onChange={(e) => analytics.set(e.currentTarget.checked)}
              />
            )
          }
        ]}
      />
    </Pane>
  );
};

export default PreferencesSection;
