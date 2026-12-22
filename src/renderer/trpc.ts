import { MutationCache, QueryClient } from '@tanstack/react-query';
import { createTRPCClient } from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';

import type { Router } from '@/core/router';
import { analytics } from '@/renderer/analytics';
import { notify } from '@/renderer/components/notify';
import { port } from '@/renderer/port';

/** Shared TanStack Query client: no retries or focus refetch, and one handler each for refused writes and for what's created. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 2_000
    }
  },
  mutationCache: new MutationCache({
    onError: notify.error,
    // Of what was created, only a column's type and an integration's provider.
    // A run names its column by ID, so it's sent where the column is known.
    onSuccess: (_, variables, __, { options }) => {
      const [resource, action] = options.mutationKey?.flat() ?? [];

      if (action !== 'create' || resource === 'run') return;

      const { type, provider } = variables as Record<string, unknown>;

      analytics.capture(`${resource}_created`, { type, provider });
    }
  })
});

/** Typed tRPC client over the core's socket. */
export const client = createTRPCClient<Router>({ links: [port] });

/** TanStack Query options proxy for every procedure on `Router`. */
export const trpc = createTRPCOptionsProxy<Router>({ client, queryClient });
