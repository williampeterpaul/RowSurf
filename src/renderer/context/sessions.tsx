import { ReactNode, createContext, useMemo } from 'react';

import type { Agent } from '@/preload';
import { useWorkspaceStorage } from '@/renderer/hooks/use-workspace-storage';

type Session = { id: string; agent: Agent; title?: string };

type Entry = { items: Session[]; active: string };

const entryDefault: Entry = {
  items: [
    { id: 'claude', agent: 'claude' },
    { id: 'codex', agent: 'codex' }
  ],
  active: 'claude'
};

interface SessionsContextValue {
  items: Session[];
  active: string;
  open: (agent: Agent) => void;
  select: (id: string) => void;
  close: (id: string) => void;
  move: (id: string, index: number) => void;
  rename: (id: string, title: string) => void;
}

export const SessionsContext = createContext<SessionsContextValue>({
  items: [],
  active: '',
  open: () => undefined,
  select: () => undefined,
  close: () => undefined,
  move: () => undefined,
  rename: () => undefined
});

/** The side panel's agent sessions, kept as tabs, with the title each one's terminal last set. */
export function SessionsProvider({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useWorkspaceStorage({
    key: 'aside:sessions',
    defaultValue: entryDefault
  });

  const value = useMemo<SessionsContextValue>(
    () => ({
      ...entry,
      open: (agent) => {
        const id = crypto.randomUUID();

        setEntry((state) => ({
          items: [...state.items, { id, agent }],
          active: id
        }));
      },
      select: (id) => setEntry((state) => ({ ...state, active: id })),
      close: (id) =>
        setEntry((state) => ({
          ...state,
          items: state.items.filter((item) => item.id !== id)
        })),
      move: (id, index) =>
        setEntry((state) => {
          const match = state.items.filter((item) => item.id === id);
          const items = state.items.filter((item) => item.id !== id);

          return { ...state, items: items.toSpliced(index, 0, ...match) };
        }),
      rename: (id, title) =>
        setEntry((state) => ({
          ...state,
          items: state.items.map((item) =>
            item.id === id ? { ...item, title } : item
          )
        }))
    }),
    [entry, setEntry]
  );

  return (
    <SessionsContext.Provider value={value}>
      {children}
    </SessionsContext.Provider>
  );
}
