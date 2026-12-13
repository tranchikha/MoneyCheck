type Listener = () => void;
const listeners = new Set<Listener>();

export function registerLocalMutationListener(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function notifyLocalMutation(): void {
  for (const fn of listeners) fn();
}
