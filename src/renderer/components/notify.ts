import { notifications } from '@mantine/notifications';

/** Shows what went wrong. A mutation that fails shows its own. */
const error = (reason: Error | string): void => {
  notifications.show({
    color: 'red',
    message: typeof reason === 'string' ? reason : reason.message
  });
};

export const notify = { error };
