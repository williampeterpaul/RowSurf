import { FunctionComponent, ReactNode } from 'react';
import { Button, Divider, Group, Modal, Stack } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';

import { ProviderLogo } from '@/renderer/components/brand/provider';
import { log } from '@/shared/log';

import type { ConnectorProps } from '.';

type Props = ConnectorProps & {
  form: UseFormReturnType<any, any>;
  children: ReactNode;
};

/** The modal around a provider's form. */
const ConnectorModal: FunctionComponent<Props> = ({
  provider,
  integration,
  form,
  children,
  onSubmit,
  onClose
}) => {
  const submit = form.onSubmit(async (values) => {
    try {
      onClose(await onSubmit(values));
    } catch (error) {
      log.error('integration.submit failed', error);
    }
  });

  const cancel = () => onClose();

  return (
    <Modal
      opened
      onClose={cancel}
      title={
        <>
          <ProviderLogo provider={provider} size={24} />
          {integration ? 'Edit integration' : `Connect with ${provider}`}
        </>
      }
      size={450}
      classNames={{ title: 'flex items-center gap-2', body: 'p-0' }}
    >
      <form onSubmit={submit}>
        <Stack gap='sm' px='md' pb='md'>
          {children}
        </Stack>
        <Divider />
        <Group justify='space-between' p='md'>
          <Button variant='default' onClick={cancel}>
            Cancel
          </Button>
          <Button type='submit' loading={form.submitting}>
            {integration ? 'Save' : 'Connect'}
          </Button>
        </Group>
      </form>
    </Modal>
  );
};

export default ConnectorModal;
