import { FunctionComponent, useContext, useDeferredValue } from 'react';
import {
  Divider,
  FocusTrap,
  getDefaultZIndex,
  Modal,
  Text,
  useMantineTheme
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useModals } from '@mantine/modals';
import { useSpotlight } from '@mantine/spotlight';
import {
  IconAdjustmentsHorizontal,
  IconBuilding,
  IconNotes,
  IconPlug,
  TablerIcon
} from '@tabler/icons-react';
import clsx from 'clsx';

import NavItem from '@/renderer/partials/layout/app/nav/item';
import { paletteStore } from '@/renderer/partials/layout/app/palette';
import { IntegrationsContext } from '@/renderer/context/integrations';
import { useSettings } from '@/renderer/hooks/use-settings';
import WorkspaceSection from './workspace';
import ContextSection from './context';
import IntegrationSection from './integration';
import PreferencesSection from './preferences';

const groups = ['Workspace', 'App'] as const;

type Tab = {
  key: string;
  label: string;
  group: (typeof groups)[number];
  icon: TablerIcon;
  section: FunctionComponent;
};

export const settingsTabs: Tab[] = [
  {
    key: 'workspace',
    label: 'Workspace',
    group: 'Workspace',
    icon: IconBuilding,
    section: WorkspaceSection
  },
  {
    key: 'context',
    label: 'AI context',
    group: 'Workspace',
    icon: IconNotes,
    section: ContextSection
  },
  {
    key: 'preferences',
    label: 'Preferences',
    group: 'App',
    icon: IconAdjustmentsHorizontal,
    section: PreferencesSection
  },
  {
    key: 'integration',
    label: 'Integrations',
    group: 'App',
    icon: IconPlug,
    section: IntegrationSection
  }
];

const SettingsModal: FunctionComponent = () => {
  const integrations = useContext(IntegrationsContext);

  const settings = useSettings();
  const palette = useSpotlight(paletteStore);
  const { modals } = useModals();
  const theme = useMantineTheme();
  const mobile = useMediaQuery(`(max-width: ${theme.breakpoints.sm})`);

  const activeTab =
    settingsTabs.find((t) => t.key === settings.tab) ?? settingsTabs[0];
  const Section = activeTab.section;
  // Every open modal hears Escape. Read a render late, or the press that closes one over this closes this too.
  const covered = useDeferredValue(
    integrations.opened || palette.opened || modals.length > 0
  );

  return (
    <Modal
      opened={settings.opened}
      onClose={settings.close}
      closeOnEscape={!covered}
      size={1000}
      padding={0}
      withCloseButton={false}
      fullScreen={mobile}
      zIndex={getDefaultZIndex('modal') - 1}
    >
      <div className={clsx('flex', mobile ? 'h-dvh' : 'h-[min(720px,85dvh)]')}>
        <aside
          data-collapsed={mobile || undefined}
          className={clsx(
            'bg-surface flex shrink-0 flex-col gap-4 p-1.5',
            !mobile && 'w-55'
          )}
        >
          {groups.map((group) => {
            const tabs = settingsTabs.filter((tab) => tab.group === group);

            return (
              <div key={group} className='flex flex-col gap-0.5'>
                <Text
                  size='xs'
                  fw={500}
                  c='dimmed'
                  className='px-2 py-1'
                  visibleFrom='sm'
                >
                  {group}
                </Text>
                {tabs.map((tab) => (
                  <NavItem
                    key={tab.key}
                    icon={tab.icon}
                    label={tab.label}
                    active={tab.key === activeTab.key}
                    compact={mobile}
                    onClick={() => settings.open(tab.key)}
                  />
                ))}
              </div>
            );
          })}
        </aside>
        <Divider orientation='vertical' />
        <Section />
      </div>
      {/* Last, so a field that asks for focus gets it first. */}
      <FocusTrap.InitialFocus />
    </Modal>
  );
};

export default SettingsModal;
