import { ReactNode, useMemo } from 'react';
import { CloseButton } from '@mantine/core';
import { useHotkeys, type HotkeyItem } from '@mantine/hooks';
import {
  DragDropContext,
  Draggable,
  Droppable,
  useKeyboardSensor,
  useMouseSensor,
  useTouchSensor,
  type Sensor,
  type SensorAPI
} from '@hello-pangea/dnd';
import clsx from 'clsx';

// Holds pointer drags on the bar, as a browser does, so a tab always drops
// where it shows. The keyboard already moves tabs only along it.
const constrainSensor =
  (useSensor: Sensor): Sensor =>
  (api) =>
    useSensor(
      useMemo(
        (): SensorAPI => ({
          ...api,
          tryGetLock: (id, stop, options) => {
            const lock = api.tryGetLock(id, stop, options);
            const target = options?.sourceEvent?.target;
            const tab =
              target instanceof Element && target.closest('[role=tab]');

            if (!lock || !tab) return lock;

            return {
              ...lock,
              fluidLift: (from) => {
                const box = tab.getBoundingClientRect();
                const bar = tab
                  .closest('[role=tablist]')
                  ?.getBoundingClientRect();
                const drag = lock.fluidLift(from);

                if (!bar) return drag;

                const min = from.x + bar.left - box.left;
                const max = from.x + bar.right - box.right;

                return {
                  ...drag,
                  move: ({ x }) =>
                    drag.move({ x: Math.min(Math.max(x, min), max), y: from.y })
                };
              }
            };
          }
        }),
        [api]
      )
    );

const sensors = [
  constrainSensor(useMouseSensor),
  constrainSensor(useTouchSensor),
  useKeyboardSensor
];

type Props<T extends { id: string }> = {
  items: T[];
  active?: string;
  action: ReactNode;
  hotkeys: boolean;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onMove: (id: string, index: number) => void;
  children: (item: T, active: boolean) => ReactNode;
};

/** Tabs that sit on the header's bottom edge, the active one joined to the page below it. Closing the active one selects its neighbour, and the last one stays open. */
export const TabBar = <T extends { id: string }>({
  items,
  active,
  action,
  hotkeys,
  onSelect,
  onClose,
  onMove,
  children
}: Props<T>): ReactNode => {
  const index = items.findIndex((item) => item.id === active);
  const select = (item?: T) => item && onSelect(item.id);
  const close = (id: string) => {
    if (items.length === 1) return;
    if (id === active) select(items[index + 1] ?? items[index - 1]);
    onClose(id);
  };

  useHotkeys(
    hotkeys
      ? [
          ['mod+W', () => active && close(active)],
          ['ctrl+Tab', () => select(items.at((index + 1) % items.length))],
          ['ctrl+shift+Tab', () => select(items.at(index - 1))],
          ...items
            .slice(0, 8)
            .map(
              (item, position): HotkeyItem => [
                `mod+${position + 1}`,
                () => select(item)
              ]
            ),
          ['mod+9', () => select(items.at(-1))]
        ]
      : [],
    []
  );

  return (
    <div className='-mb-px flex h-8.5 min-w-0 flex-1 items-center self-end pl-3'>
      <DragDropContext
        enableDefaultSensors={false}
        sensors={sensors}
        onDragEnd={({ draggableId, destination }) =>
          destination && onMove(draggableId, destination.index)
        }
      >
        <Droppable droppableId='tabs' direction='horizontal'>
          {(droppable) => (
            <div
              ref={droppable.innerRef}
              {...droppable.droppableProps}
              role='tablist'
              className='flex h-full min-w-0'
            >
              {items.map((item, index) => (
                <Draggable key={item.id} draggableId={item.id} index={index}>
                  {(draggable, snapshot) => (
                    <div
                      ref={draggable.innerRef}
                      {...draggable.draggableProps}
                      {...draggable.dragHandleProps}
                      role='tab'
                      tabIndex={0}
                      aria-selected={item.id === active}
                      onClick={() => onSelect(item.id)}
                      onKeyDown={(e) => e.key === 'Enter' && onSelect(item.id)}
                      // Dragging cancels mousedown, so the tab takes focus
                      // itself, which blurs and so saves a cell or name being
                      // edited.
                      onMouseDown={(e) =>
                        e.defaultPrevented &&
                        e.currentTarget.focus({ preventScroll: true })
                      }
                      onAuxClick={(e) => e.button === 1 && close(item.id)}
                      className={clsx(
                        'group relative flex h-full w-50 min-w-0 items-center gap-1 rounded-t-md border border-b-0 px-2 pb-0.5 select-none',
                        item.id === active
                          ? [
                              'border-border bg-body',
                              'before:absolute before:bottom-0 before:-left-2 before:size-2 before:rounded-br-md before:border-r before:border-b before:border-border before:shadow-[2px_2px_0_2px_var(--mantine-color-body)]',
                              'after:absolute after:-right-2 after:bottom-0 after:size-2 after:rounded-bl-md after:border-b after:border-l after:border-border after:shadow-[-2px_2px_0_2px_var(--mantine-color-body)]'
                            ]
                          : [
                              'isolate border-transparent text-dimmed before:absolute before:inset-x-1 before:top-[3px] before:bottom-[5px] before:-z-10 before:rounded-md hover:before:bg-hover',
                              snapshot.isDragging &&
                                'before:bg-surface before:tint'
                            ]
                      )}
                    >
                      {children(item, item.id === active)}
                      {items.length > 1 && (
                        <CloseButton
                          size='sm'
                          aria-label='Close tab'
                          className={clsx(
                            'shrink-0',
                            item.id !== active &&
                              'opacity-0 group-hover:opacity-100'
                          )}
                          onClick={(e) => {
                            e.stopPropagation();
                            close(item.id);
                          }}
                        />
                      )}
                    </div>
                  )}
                </Draggable>
              ))}
              {droppable.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
      <div className='ml-1 pb-0.5'>{action}</div>
    </div>
  );
};
