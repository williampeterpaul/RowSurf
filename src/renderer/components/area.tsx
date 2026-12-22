import type { ComponentProps, FunctionComponent } from 'react';

/** An empty box at a place in the window, for a popover, menu or tooltip to open from where no element stands, as over a canvas. */
const Area: FunctionComponent<
  ComponentProps<'div'> & {
    bounds: Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>;
  }
> = ({ bounds: { x, y, width, height }, ...props }) => (
  <div
    {...props}
    className='pointer-events-none fixed'
    style={{ left: x, top: y, width, height }}
  />
);

export default Area;
