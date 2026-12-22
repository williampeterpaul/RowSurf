import { FunctionComponent } from 'react';
import { Pill, Popover } from '@mantine/core';
import { IconFilter } from '@tabler/icons-react';

import type { Rules } from '@/shared/rules/match';
import ToolbarButton from '@/renderer/components/toolbar-button';
import {
  members as filterMembers,
  type Member
} from '@/shared/registries/filters/members';

import Where from './where';

type Props = {
  members: Member[];
  rules: Rules;
  onRules: (rules: Rules) => void;
};

const Filters: FunctionComponent<Props> = ({ members, rules, onRules }) => (
  <>
    <Popover
      position='bottom-start'
      width={760}
      middlewares={{ shift: true, flip: true }}
    >
      <Popover.Target>
        <ToolbarButton leftSection={<IconFilter size={14} />}>
          Filters
        </ToolbarButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Where members={members} rules={rules} onChange={onRules} />
      </Popover.Dropdown>
    </Popover>
    {rules.rules.map((rule, i) => (
      <Pill
        key={`${rule.member}-${i}`}
        maw={240}
        className='bg-hover'
        withRemoveButton
        onRemove={() =>
          onRules({
            ...rules,
            rules: rules.rules.filter((_, j) => j !== i)
          })
        }
      >
        {filterMembers.phrase(rule, members)}
      </Pill>
    ))}
  </>
);

export default Filters;
