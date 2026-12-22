import { FunctionComponent } from 'react';
import { Group, Input, NumberInput, Text, TextInput } from '@mantine/core';
import { schemaResolver, useForm } from '@mantine/form';
import { z } from 'zod/v4';

import type { Header } from '@/shared/entities/integration';
import { headers } from '@/shared/actions/http/schema';
import { endpoint } from '@/shared/actions/shared';
import { TextPairs } from '@/renderer/partials/sections/table/fields/editors/pairs';
import seed from '@/shared/registries/integrations/integrations.json';

import type { ConnectorProps } from '.';
import ConnectorModal from './modal';

const provider = 'HTTP';

const schema = z.object({
  provider: z.string(),
  name: z
    .string()
    .trim()
    .min(1, 'Please input a valid name')
    .max(128, 'Please input a valid name'),
  endpoint,
  headers,
  limits: z.object({
    concurrent: z.number({ error: 'Please input a valid limit' })
  })
});

const HttpConnector: FunctionComponent<ConnectorProps> = (props) => {
  const form = useForm({
    mode: 'uncontrolled',
    initialValues: {
      provider,
      name: props.integration?.name ?? '',
      endpoint: props.integration?.endpoint ?? '',
      headers: [] as Header[],
      limits:
        props.integration?.limits ??
        seed.find(({ key }) => key === provider)!.limits
    },
    validate: schemaResolver(schema, { sync: true }),
    transformValues: ({ limits, ...values }) => ({
      ...values,
      limits: { ...limits, rpm: limits.rpm || undefined }
    })
  });

  return (
    <ConnectorModal {...props} form={form}>
      <TextInput
        label='Name'
        placeholder='My connection'
        key={form.key('name')}
        {...form.getInputProps('name')}
      />
      <TextInput
        label='Base URL'
        placeholder='https://api.example.com'
        key={form.key('endpoint')}
        {...form.getInputProps('endpoint')}
      />
      <Input.Wrapper
        label='Headers'
        description={
          props.integration &&
          'Leave empty to keep the saved headers. A new site clears them.'
        }
      >
        <TextPairs
          pairs={form.getValues().headers}
          errors={form.errors as Record<string, string>}
          path='headers'
          placeholder='Name'
          onChange={(pairs) => form.setFieldValue('headers', pairs)}
        />
      </Input.Wrapper>
      <Text size='xs' c='dimmed'>
        HTTP request columns call paths under this base URL with these headers.
        Put an API key in a header, such as Authorization.
      </Text>
      <Group grow gap='xs' align='flex-start'>
        <NumberInput
          label='Calls at once'
          min={1}
          max={500}
          allowDecimal={false}
          allowNegative={false}
          clampBehavior='strict'
          key={form.key('limits.concurrent')}
          {...form.getInputProps('limits.concurrent')}
        />
        <NumberInput
          label='Calls a minute'
          min={1}
          allowDecimal={false}
          allowNegative={false}
          clampBehavior='strict'
          thousandSeparator=','
          key={form.key('limits.rpm')}
          {...form.getInputProps('limits.rpm')}
        />
      </Group>
    </ConnectorModal>
  );
};

export default HttpConnector;
