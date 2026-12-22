// Must stay the first stylesheet: its `@layer` order statement only applies
// if no other layer has been declared before it.
import '@/renderer/styles/globals.css';
import '@mantine/core/styles.layer.css';
import '@mantine/notifications/styles.layer.css';
import '@mantine/nprogress/styles.layer.css';
import '@mantine/spotlight/styles.layer.css';
import '@fontsource-variable/inter';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/700.css';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Route, Switch } from 'wouter';
import { z } from 'zod';
import { MantineProvider, useComputedColorScheme } from '@mantine/core';
import { ModalsProvider } from '@mantine/modals';
import { Notifications } from '@mantine/notifications';
import { QueryClientProvider } from '@tanstack/react-query';

import { analytics } from '@/renderer/analytics';
import { resolver, theme } from '@/renderer/theme';
import { palette } from '@/renderer/theme/palettes';
import { queryClient } from '@/renderer/trpc';
import NotFound from '@/renderer/components/not-found';
import { WorkspaceRoot } from '@/renderer/context/workspace-root';
import AppLayout from '@/renderer/partials/layout/app/shell';
import Table from '@/renderer/partials/sections/portal/page';
import Home from '@/renderer/pages/home';
import Workspace from '@/renderer/pages/workspace';

// Served only in development.
const Styleguide = import.meta.env.DEV
  ? lazy(() => import('@/renderer/pages/styleguide'))
  : NotFound;

// The page's policy allows no eval, which zod would otherwise try.
z.config({ jitless: true });

analytics.start();

/** The page's background, which the window takes as its own. */
const ThemeColor = () => {
  const scheme = useComputedColorScheme('dark');

  return <meta name='theme-color' content={palette[scheme].body} />;
};

createRoot(document.getElementById('root')!).render(
  <MantineProvider
    theme={theme}
    cssVariablesResolver={resolver}
    defaultColorScheme='dark'
  >
    <title>RowSurf</title>
    <ThemeColor />
    <Notifications />
    <ModalsProvider>
      <QueryClientProvider client={queryClient}>
        <Switch>
          <Route path='/' component={Home} />
          <Route path='/app/:workspace' nest>
            <WorkspaceRoot>
              <AppLayout>
                <Switch>
                  <Route path='/' component={Workspace} />
                  <Route path='/tables/:table' component={Table} />
                  <Route component={NotFound} />
                </Switch>
              </AppLayout>
            </WorkspaceRoot>
          </Route>
          <Route path='/styleguide'>
            <Suspense>
              <Styleguide />
            </Suspense>
          </Route>
          <Route component={NotFound} />
        </Switch>
      </QueryClientProvider>
    </ModalsProvider>
  </MantineProvider>
);
