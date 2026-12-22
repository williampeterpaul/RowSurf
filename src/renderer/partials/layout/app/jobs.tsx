import { FunctionComponent, useContext } from 'react';
import { ActionIcon, Loader, Stack, Text, Tooltip } from '@mantine/core';
import { IconPlayerStopFilled } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';

import type Job from '@/shared/entities/job';
import { WorkspacesContext } from '@/renderer/context/workspaces';
import { client, trpc } from '@/renderer/trpc';
import { statuses } from '@/shared/jobs';

const Jobs: FunctionComponent = () => {
  const workspaces = useContext(WorkspacesContext);

  const jobs = useQuery(
    trpc.job.list.queryOptions({
      workspace: workspaces.id,
      status: statuses.open
    })
  );
  const stop = useMutation({
    mutationFn: (list: Job[]) =>
      Promise.all(
        list.map(({ id }) =>
          client.job.remove.mutate({ workspace: workspaces.id, id })
        )
      )
  });

  const list = jobs.data ?? [];

  if (!list.length) return null;

  return (
    <Tooltip
      label={
        <Stack gap={6}>
          {list.map((job) => (
            <div key={job.id}>
              <Text size='xs' fw={500}>
                {job.name ?? job.type}
              </Text>
              <Text size='xs' opacity={0.7}>
                {job.stage ?? 'Starting'}
              </Text>
            </div>
          ))}
        </Stack>
      }
      multiline
      maw={260}
      withArrow
    >
      <ActionIcon
        className='group/stop'
        loading={stop.isPending}
        onClick={() => stop.mutate(list)}
        aria-label={`Stop ${list.length} running`}
      >
        <Loader
          size={16}
          color='var(--mantine-color-gray-light-color)'
          className='group-hover/stop:hidden group-focus-visible/stop:hidden'
        />
        <IconPlayerStopFilled
          size={16}
          className='hidden group-hover/stop:block group-focus-visible/stop:block'
        />
      </ActionIcon>
    </Tooltip>
  );
};

export default Jobs;
