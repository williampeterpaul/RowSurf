import { FunctionComponent, ReactNode } from 'react';
import { Group, Kbd } from '@mantine/core';
import { useOs } from '@mantine/hooks';

/** The key held for app shortcuts, as this machine labels it. */
export const useMod = (): string => (useOs() === 'macos' ? '⌘' : 'Ctrl');

/** A button's label, with the keys that press it. */
export const Shortcut: FunctionComponent<{
  children: ReactNode;
  keys: string[];
}> = ({ children, keys }) => (
  <Group gap='xs' wrap='nowrap'>
    {children}
    <Group gap={4} wrap='nowrap'>
      {keys.map((key) => (
        <Kbd
          key={key}
          size='xs'
          style={{
            border: 0,
            color: 'inherit',
            fontFamily: 'inherit',
            background: 'color-mix(in srgb, currentColor 12%, transparent)'
          }}
        >
          {key}
        </Kbd>
      ))}
    </Group>
  </Group>
);
