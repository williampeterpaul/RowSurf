import { FunctionComponent, useContext, useEffect } from 'react';
import { Button, Group, Input, Menu, Select } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';

import RowMenu from '@/renderer/components/row-menu';
import { IntegrationsContext } from '@/renderer/context/integrations';
import { trpc } from '@/renderer/trpc';

type Props = {
  provider: string;
  value?: string;
  error?: string;
  label?: string;
  placeholder?: string;
  item?: string;
  button: string;
  onChange: (id: string) => void;
};

/** The provider's account an action runs with, picked from those connected or connected from here. */
export const AccountSelect: FunctionComponent<Props> = ({
  provider,
  value,
  error,
  label = 'Account',
  placeholder = 'Select an account',
  item = 'Connect new account',
  button,
  onChange
}) => {
  const integrations = useContext(IntegrationsContext);

  const list = useQuery(trpc.integration.list.queryOptions());

  const accounts = (list.data ?? []).filter(
    (integration) => integration.provider === provider
  );

  useEffect(() => {
    if (!value && accounts.length === 1) onChange(accounts[0].id);
  }, [accounts.length]);

  // An account connected from here is the one picked.
  const connect = () =>
    integrations.connect(provider, ({ id }) => onChange(id));

  return (
    <Input.Wrapper label={label} error={error}>
      {accounts.length ? (
        <Group gap={4} wrap='nowrap'>
          <Select
            className='flex-1'
            placeholder={placeholder}
            error={!!error}
            data={accounts.map(({ id, name }) => ({ value: id, label: name }))}
            value={value ?? null}
            onChange={(id) => id && id !== value && onChange(id)}
          />
          <RowMenu width={200} withinPortal={false}>
            <Menu.Item leftSection={<IconPlus size={14} />} onClick={connect}>
              {item}
            </Menu.Item>
          </RowMenu>
        </Group>
      ) : (
        <Button
          variant='default'
          fullWidth
          leftSection={<IconPlus size={14} />}
          onClick={connect}
        >
          {button}
        </Button>
      )}
    </Input.Wrapper>
  );
};
