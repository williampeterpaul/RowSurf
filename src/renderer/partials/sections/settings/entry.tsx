import { FunctionComponent, useContext, useState } from 'react';
import { Text, Textarea } from '@mantine/core';
import { useDebouncedCallback } from '@mantine/hooks';
import { IconEye, IconPencil } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';

import Markdown from '@/renderer/components/markdown';
import NameInput from '@/renderer/components/name-input';
import ToolbarButton from '@/renderer/components/toolbar-button';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { queryClient, trpc } from '@/renderer/trpc';
import Pane from './pane';

type Props = {
  id: string;
  onCreate: (id: string) => void;
  onClose: () => void;
};

// An example rather than a hint, to show the text can be Markdown
const placeholder = `## What we do
We sell **payroll software** to small businesses.

## Who we sell to
- Founders and HR leads
- Companies with 10 to 200 people`;

/** An entry of the workspace's AI context, its text saved as it's typed. A new one starts with its name, which its key comes from. */
const Entry: FunctionComponent<Props> = ({ id, onCreate, onClose }) => {
  const workspaces = useContext(WorkspacesContext);

  const input = { workspace: workspaces.id };
  const context = useQuery(trpc.context.get.queryOptions(input));
  const createEntry = useMutation(
    trpc.context.create.mutationOptions({
      onSuccess: ({ key, ...entry }) => {
        queryClient.setQueryData(trpc.context.get.queryKey(input), (cache) => ({
          ...cache,
          [key]: entry
        }));
        onCreate(key);
      }
    })
  );
  const updateEntry = useMutation(trpc.context.update.mutationOptions());
  const save = useDebouncedCallback(
    (value: string) => updateEntry.mutate({ ...input, key: id, value }),
    { delay: 500, flushOnUnmount: true }
  );

  const [draft, setDraft] = useState<string>();
  const [preview, setPreview] = useState(false);

  const entry = context.data?.[id];
  const value = draft ?? entry?.value ?? '';
  const PreviewIcon = preview ? IconPencil : IconEye;

  return (
    <Pane
      onBack={onClose}
      title={
        <NameInput
          variant='unstyled'
          autoFocus={!entry}
          placeholder='Name, such as Business context'
          maxLength={128}
          value={entry?.name ?? ''}
          onSave={(name) =>
            entry
              ? updateEntry.mutate({ ...input, key: id, name })
              : createEntry.mutate({ ...input, name, value })
          }
        />
      }
      action={
        entry && (
          <ToolbarButton
            leftSection={<PreviewIcon size={14} />}
            onClick={() => setPreview(!preview)}
          >
            {preview ? 'Edit' : 'Preview'}
          </ToolbarButton>
        )
      }
    >
      {!entry ? (
        <Text c='dimmed'>
          Name the entry, then write what the AI should know.
        </Text>
      ) : preview ? (
        value.trim() ? (
          <Markdown>{value}</Markdown>
        ) : (
          <Text c='dimmed'>Nothing to preview yet</Text>
        )
      ) : (
        <Textarea
          variant='unstyled'
          autoFocus
          aria-label='Text'
          placeholder={placeholder}
          maxLength={4000}
          value={value}
          data-mantine-stop-propagation
          onChange={(e) => {
            setDraft(e.currentTarget.value);
            save(e.currentTarget.value);
          }}
          onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.blur()}
          classNames={{
            root: 'flex flex-1 flex-col',
            wrapper: 'flex flex-1',
            input:
              'field-sizing-content h-auto w-full resize-none py-0 leading-normal'
          }}
        />
      )}
    </Pane>
  );
};

export default Entry;
