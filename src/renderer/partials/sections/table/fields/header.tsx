import {
  FunctionComponent,
  ReactElement,
  ReactNode,
  useContext,
  useState
} from 'react';
import { Menu, Popover, PopoverProps, getDefaultZIndex } from '@mantine/core';
import type { Rectangle } from '@glideapps/glide-data-grid';

import type Field from '@/shared/entities/field';
import type { FieldListed } from '@/core/services/fields';
import { catalog, isGroup, type Node } from '@/renderer/catalog';
import Area from '@/renderer/components/area';
import { FieldsContext } from '@/renderer/context/fields';
import { IntegrationsContext } from '@/renderer/context/integrations';
import { upstream } from '@/shared/fields/definition';
import { references, types } from '@/shared/fields/types';

import { groups, ui } from './editors';
import FieldForm from './form';

/** A column's form. While an account is connected from inside it, it stays open, under the modal's overlay with the rest of the page. */
const popover = (connecting: boolean): PopoverProps => ({
  position: 'bottom-start',
  trapFocus: !connecting,
  closeOnClickOutside: !connecting,
  closeOnEscape: !connecting,
  zIndex: connecting ? getDefaultZIndex('modal') - 1 : undefined
});

type Props = {
  field: FieldListed;
  /** Where its header is, in the window. */
  bounds: Rectangle;
  onClose: () => void;
};

/** A column's settings, opened from its header; a column whose settings follow another's has none to open. */
export const FieldSettings: FunctionComponent<Props> = ({
  field,
  bounds,
  onClose
}) => {
  const fields = useContext(FieldsContext);
  const integrations = useContext(IntegrationsContext);

  const { compute } = types[field.type];
  const [source] = upstream.list(fields.list, references.compute(field));
  const isComputed =
    !!source &&
    !!Object.keys(compute?.field(field.metadata, source) ?? {}).length;

  if (isComputed) return null;

  return (
    <Popover
      {...popover(integrations.opened)}
      width={ui[field.type].width}
      opened
      onChange={(open) => !open && onClose()}
    >
      <Popover.Target>
        <Area bounds={bounds} />
      </Popover.Target>
      <Popover.Dropdown p={4}>
        <FieldForm type={field.type} field={field} onDone={onClose} />
      </Popover.Dropdown>
    </Popover>
  );
};

/** Adds a column: its target picks what to add, a group opening its types, then the form sets it up. */
export const AddField: FunctionComponent<{ children: ReactElement }> = ({
  children
}) => {
  const integrations = useContext(IntegrationsContext);

  const [type, setType] = useState<Field['type']>();

  const render = (node: Node): ReactNode => {
    if (isGroup(node)) {
      const Icon = groups[node.group];

      return (
        <Menu.Sub key={node.group}>
          <Menu.Sub.Target>
            <Menu.Sub.Item leftSection={<Icon size={14} />}>
              {node.group}
            </Menu.Sub.Item>
          </Menu.Sub.Target>
          <Menu.Sub.Dropdown>{node.types.map(render)}</Menu.Sub.Dropdown>
        </Menu.Sub>
      );
    }

    const Icon = ui[node].icon;

    return (
      <Menu.Item
        key={node}
        leftSection={<Icon size={14} />}
        onClick={() => setType(node)}
      >
        {types[node].name}
      </Menu.Item>
    );
  };

  return (
    <Popover
      {...popover(integrations.opened)}
      width={type && ui[type].width}
      opened={!!type}
      onChange={(open) => !open && setType(undefined)}
    >
      <Popover.Target>
        <div onClick={() => type && setType(undefined)}>
          <Menu position='bottom-start' width={160} disabled={!!type}>
            <Menu.Target>{children}</Menu.Target>
            <Menu.Dropdown>{catalog.map(render)}</Menu.Dropdown>
          </Menu>
        </div>
      </Popover.Target>
      <Popover.Dropdown p={4}>
        {type && (
          <FieldForm
            key={type}
            type={type}
            field={null}
            onDone={() => setType(undefined)}
          />
        )}
      </Popover.Dropdown>
    </Popover>
  );
};
