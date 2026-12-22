import { Button } from '@mantine/core';

/** A button in a bar, filled only under the pointer or while its menu is open. */
const ToolbarButton = Button.withProps({
  variant: 'subtle',
  color: 'gray',
  classNames: { root: 'aria-expanded:bg-hover' }
});

export default ToolbarButton;
