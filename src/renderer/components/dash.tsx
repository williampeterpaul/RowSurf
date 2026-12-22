import { Box } from '@mantine/core';

/** Stands in for a value that isn't there. */
const Dash = () => (
  <Box
    component='span'
    display='inline-block'
    w={10}
    h={1.5}
    bg='var(--mantine-color-placeholder)'
    bdrs='xl'
    className='align-middle'
  />
);

export default Dash;
