import {
  AppShell,
  AppShellResizeSizes,
  CloseButton,
  Group,
  useAppShellResize,
  useMantineTheme
} from '@mantine/core';
import {
  useDidUpdate,
  useDisclosure,
  useLocalStorage,
  useMediaQuery,
  useOs
} from '@mantine/hooks';
import {
  IconLayoutSidebar,
  IconLayoutSidebarRight,
  IconSearch
} from '@tabler/icons-react';
import clsx from 'clsx';
import {
  FunctionComponent,
  ReactNode,
  Suspense,
  SyntheticEvent,
  lazy,
  useState
} from 'react';

import Navbar from './nav';
import CommandPalette from './command-palette';
import Jobs from './jobs';
import { palette } from './palette';
import Sessions from './sessions';
import Tabs from './tabs';
import IconButton from '@/renderer/components/icon-button';
import { SessionsProvider } from '@/renderer/context/sessions';
import SettingsModal from '@/renderer/partials/sections/settings/modal';

const STYLES = {
  pane: 'flex min-h-0 flex-1 flex-col overflow-hidden'
} as const;

const Agents = lazy(() => import('./agents'));

type Props = {
  children: ReactNode;
};

const AppLayout: FunctionComponent<Props> = ({ children }) => {
  const [mobile, navMobile] = useDisclosure(false);
  const [navOpened, setNavOpened] = useLocalStorage({
    key: 'layout:nav',
    defaultValue: true,
    getInitialValueInEffect: false
  });
  const [asideOpened, setAsideOpened] = useLocalStorage({
    key: 'layout:aside',
    defaultValue: true,
    getInitialValueInEffect: false
  });
  const [sizes, setSizes] = useLocalStorage<AppShellResizeSizes>({
    key: 'layout:sizes',
    defaultValue: {},
    getInitialValueInEffect: false
  });
  const resize = useAppShellResize({
    navbar: {
      min: 200,
      max: 400,
      collapseThreshold: 100,
      label: 'Resize sidebar'
    },
    aside: {
      min: 320,
      max: 800,
      collapseThreshold: 160,
      label: 'Resize side panel'
    },
    initialSizes: sizes,
    onCollapseChange: (section, collapsed) =>
      section === 'navbar'
        ? setNavOpened(!collapsed)
        : setAsideOpened(!collapsed)
  });
  const theme = useMantineTheme();
  const desktop = useMediaQuery(
    `(min-width: ${theme.breakpoints.sm})`,
    undefined,
    { getInitialValueInEffect: false }
  );
  const mac = useOs({ getValueInEffect: false }) === 'macos';

  const [started, setStarted] = useState(asideOpened);
  const [side, setSide] = useState<'main' | 'aside'>('main');

  const compact = desktop && !navOpened;
  const panel = desktop && asideOpened && side === 'aside';

  useDidUpdate(() => {
    if (asideOpened) setStarted(true);
  }, [asideOpened]);

  useDidUpdate(
    () => setSizes(resize.sizes),
    [resize.navbar.size, resize.aside.size]
  );

  // The side last clicked or focused takes the tab shortcuts; menus and other
  // portals leave it as it is.
  const track = (event: SyntheticEvent<HTMLElement>) => {
    if (
      event.target instanceof Element &&
      event.currentTarget.contains(event.target)
    )
      setSide(event.target.closest('[data-side=aside]') ? 'aside' : 'main');
  };

  const toggleAside = () => {
    setAsideOpened((opened) => !opened);
    setSide('aside');
  };

  return (
    <SessionsProvider>
      <AppShell
        header={{ height: 40 }}
        navbar={{
          width: 240,
          breakpoint: 'sm',
          collapsed: { mobile: !mobile }
        }}
        aside={{
          width: 420,
          breakpoint: 'sm',
          collapsed: { mobile: !asideOpened, desktop: !asideOpened }
        }}
        resize={resize}
        mod={{ 'nav-collapsed': compact }}
        onPointerDownCapture={track}
        onFocusCapture={track}
      >
        <AppShell.Header className='bg-surface drag'>
          <Group h='100%' gap={0} wrap='nowrap'>
            {/* On macOS the traffic lights take the left. Elsewhere the icons do, in line with the sidebar's. */}
            <Group
              gap={4}
              wrap='nowrap'
              justify={mac ? 'flex-end' : 'flex-start'}
              h='100%'
              w='var(--app-shell-navbar-offset)'
              className={clsx(
                'min-w-fit shrink-0 pt-1.5 pr-1.5',
                mac ? 'pl-[max(1rem,env(titlebar-area-x,0px))]' : 'pl-2.25',
                desktop && navOpened && 'border-r border-border'
              )}
            >
              <IconButton label='Search' shortcut='K' onClick={palette.open}>
                <IconSearch size={16} />
              </IconButton>
              <IconButton
                label='Toggle sidebar'
                onClick={
                  desktop
                    ? () => setNavOpened((opened) => !opened)
                    : navMobile.toggle
                }
              >
                <IconLayoutSidebar size={16} />
              </IconButton>
            </Group>
            <Tabs hotkeys={!panel} />
            <Group
              gap={4}
              ml='sm'
              wrap='nowrap'
              justify='flex-end'
              h='100%'
              w='var(--app-shell-aside-offset)'
              mod={{ side: 'aside' }}
              className={clsx(
                'shrink-0 pt-1.5 pr-[max(0.375rem,100vw_-_env(titlebar-area-x,0px)_-_env(titlebar-area-width,100vw))]',
                desktop && asideOpened ? 'border-l border-border' : 'min-w-fit'
              )}
            >
              {desktop && asideOpened && <Sessions hotkeys={panel} />}
              <Jobs />
              <IconButton label='Toggle side panel' onClick={toggleAside}>
                <IconLayoutSidebarRight size={16} />
              </IconButton>
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar className='bg-surface' mod={{ collapsed: compact }}>
          <div className={STYLES.pane}>
            <Group justify='flex-end' p='xs' pb={0} hiddenFrom='sm'>
              <CloseButton onClick={navMobile.close} aria-label='Close menu' />
            </Group>
            <Navbar
              compact={compact}
              onNavigate={navMobile.close}
              onToggleAgent={toggleAside}
            />
          </div>
        </AppShell.Navbar>

        <AppShell.Aside mod={{ side: 'aside' }}>
          <div className={STYLES.pane}>
            {started && (
              <Suspense>
                <Agents autoFocus={panel} />
              </Suspense>
            )}
          </div>
        </AppShell.Aside>

        <AppShell.Main className='flex h-dvh flex-col'>
          <div className='relative min-h-0 flex-1 overflow-y-auto'>
            {children}
          </div>
        </AppShell.Main>
      </AppShell>
      <SettingsModal />
      <CommandPalette />
    </SessionsProvider>
  );
};

export default AppLayout;
