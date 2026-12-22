import { FunctionComponent, ReactNode } from 'react';
import { ThemeIcon } from '@mantine/core';

const IconTile: FunctionComponent<{ children: ReactNode }> = ({ children }) => (
  <ThemeIcon variant='default' size={26} className='shrink-0'>
    {children}
  </ThemeIcon>
);

export default IconTile;
