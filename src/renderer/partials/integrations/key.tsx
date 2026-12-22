import { FunctionComponent } from 'react';
import { PasswordInput, Text, TextInput } from '@mantine/core';
import { schemaResolver, useForm } from '@mantine/form';
import { z } from 'zod/v4';

import seed from '@/shared/registries/integrations/integrations.json';

import type { ConnectorProps } from '.';
import ConnectorModal from './modal';

const KeyConnector: FunctionComponent<ConnectorProps> = (props) => {
  const entry = seed.find(({ key }) => key === props.provider);
  const label = entry?.token ?? 'API key';
  const token = z.string().trim().max(256, `Please input a valid ${label}`);
  const schema = z.object({
    provider: z.string(),
    name: z
      .string()
      .trim()
      .min(1, 'Please input a valid name')
      .max(128, 'Please input a valid name'),
    token: token.min(1, `Please input a valid ${label}`)
  });

  const form = useForm({
    mode: 'uncontrolled',
    initialValues: {
      provider: props.provider,
      name: props.integration?.name ?? '',
      token: ''
    },
    validate: schemaResolver(
      props.integration ? schema.extend({ token }) : schema,
      { sync: true }
    )
  });

  return (
    <ConnectorModal {...props} form={form}>
      <TextInput
        label='Name'
        placeholder='My connection'
        key={form.key('name')}
        {...form.getInputProps('name')}
      />
      <PasswordInput
        label={label.charAt(0).toUpperCase() + label.slice(1)}
        placeholder={
          props.integration
            ? `Leave blank to keep the saved ${label}`
            : `Your ${props.provider} ${label}`
        }
        key={form.key('token')}
        {...form.getInputProps('token')}
      />
      <Text size='xs' c='dimmed'>
        {entry?.help}
      </Text>
    </ConnectorModal>
  );
};

export default KeyConnector;
