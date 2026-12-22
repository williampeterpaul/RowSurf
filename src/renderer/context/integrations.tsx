import { ReactNode, createContext, useEffect, useMemo, useState } from 'react';
import { createSpotlight, useSpotlight } from '@mantine/spotlight';
import { useMutation, useQuery } from '@tanstack/react-query';

import type Integration from '@/shared/entities/integration';
import { ProviderLogo } from '@/renderer/components/brand/provider';
import SpotlightPicker from '@/renderer/components/spotlight-picker';
import { connector } from '@/renderer/partials/integrations';
import { queryClient, trpc } from '@/renderer/trpc';
import seed from '@/shared/registries/integrations/integrations.json';

/** What the modal open connects, `onConnect` given the account it makes, or the account it edits. */
type Entry = {
  provider: string;
  integration?: Integration;
  onConnect?: (integration: Integration) => void;
};

interface IntegrationsContextValue {
  /** Opens the provider picker to connect a new integration. */
  pick: () => void;
  /** Opens the edit modal for an existing integration. */
  edit: (integration: Integration) => void;
  /** Opens the provider's connect modal, `onConnect` given the account it makes. */
  connect: (provider: string, onConnect?: Entry['onConnect']) => void;
  /** Whether the provider picker or an account's modal is open. */
  opened: boolean;
}

export const IntegrationsContext = createContext<IntegrationsContextValue>({
  pick: () => undefined,
  edit: () => undefined,
  connect: () => undefined,
  opened: false
});

const [pickerStore, picker] = createSpotlight();

export function IntegrationsProvider({ children }: { children: ReactNode }) {
  const integrations = useQuery(trpc.integration.list.queryOptions());
  const createIntegration = useMutation(
    trpc.integration.create.mutationOptions({
      onSuccess: (entity) =>
        queryClient.setQueryData(trpc.integration.list.queryKey(), (list) =>
          list ? [...list, entity] : [entity]
        )
    })
  );
  const updateIntegration = useMutation(
    trpc.integration.update.mutationOptions({
      onSuccess: (entity) =>
        queryClient.setQueryData(trpc.integration.list.queryKey(), (list) =>
          list?.map((item) =>
            item.id === entity.id ? { ...item, ...entity } : item
          )
        )
    })
  );

  const { opened: picking } = useSpotlight(pickerStore);
  const [entry, setEntry] = useState<Entry>();

  const list = integrations.data ?? [];
  const Connector = entry && connector(entry.provider);
  const value = useMemo<IntegrationsContextValue>(
    () => ({
      pick: picker.open,
      edit: (integration) =>
        setEntry({ provider: integration.provider, integration }),
      connect: (provider, onConnect) => setEntry({ provider, onConnect }),
      opened: picking || !!entry
    }),
    [picking, entry]
  );
  const groups = useMemo(
    () =>
      [
        ...Map.groupBy(
          seed.filter(
            ({ key, multiple }) =>
              multiple || !list.some((item) => item.provider === key)
          ),
          ({ group }) => group
        )
      ].map(([label, entries]) => ({
        label,
        actions: entries.map(({ key, description }) => ({
          id: key,
          label: key,
          description,
          leftSection: <ProviderLogo provider={key} size={32} />,
          onClick: () => setEntry({ provider: key })
        }))
      })),
    [list]
  );

  useEffect(() => {
    seed.forEach(({ logo }) => {
      if (logo) new Image().src = logo;
    });
  }, []);

  return (
    <IntegrationsContext.Provider value={value}>
      <SpotlightPicker
        store={pickerStore}
        groups={groups}
        placeholder='Search providers…'
        empty='No providers found'
        dimmedSections={false}
      />

      {Connector && (
        <Connector
          provider={entry.provider}
          integration={entry.integration}
          onSubmit={(values) =>
            entry.integration
              ? updateIntegration.mutateAsync({
                  id: entry.integration.id,
                  ...values
                } as Parameters<typeof updateIntegration.mutateAsync>[0])
              : createIntegration.mutateAsync(
                  values as Parameters<typeof createIntegration.mutateAsync>[0]
                )
          }
          onClose={(integration) => {
            if (integration) entry.onConnect?.(integration);
            setEntry(undefined);
          }}
        />
      )}

      {children}
    </IntegrationsContext.Provider>
  );
}
