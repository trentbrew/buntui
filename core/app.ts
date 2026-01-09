import type { Frame } from './terminal';
import { Terminal } from './terminal';

export type Key = {
  name: string;
  sequence: string;
  char?: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
};

export type Event =
  | { type: 'tick' }
  | { type: 'resize'; cols: number; rows: number }
  | { type: 'key'; key: Key };

export type UpdateResult<State> = void | State | boolean;

export type RunAppOptions<State> = {
  terminal?: Terminal;
  initialState: State;
  view: (state: State, frame: Frame) => void;
  update?: (state: State, event: Event) => UpdateResult<State>;
  shouldExit?: (state: State, event: Event) => boolean;
  tickMs?: number;
  redrawOnTick?: boolean;
  runInNonInteractive?: boolean;
};

export async function runApp<State>(
  options: RunAppOptions<State>,
): Promise<State> {
  const term = options.terminal ?? new Terminal();
  const tickMs = options.tickMs ?? 250;
  const redrawOnTick = options.redrawOnTick ?? true;

  let state = options.initialState;

  const queue: Event[] = [];
  let resolved = false;
  let resolveWake: (() => void) | null = null;

  const wake = (): Promise<void> =>
    new Promise<void>((resolve) => {
      resolved = false;
      resolveWake = () => {
        if (resolved) return;
        resolved = true;
        resolve();
      };
    });

  const enqueue = (ev: Event): void => {
    queue.push(ev);
    resolveWake?.();
  };

  const interactive = !!process.stdout.isTTY && !!process.stdin.isTTY;

  if (!interactive && !options.runInNonInteractive) {
    term.draw((f) => options.view(state, f));
    return state;
  }

  const onResize = () => {
    enqueue({
      type: 'resize',
      cols: process.stdout.columns ?? 80,
      rows: process.stdout.rows ?? 24,
    });
  };

  const onSigint = () => {
    enqueue({ type: 'key', key: { name: 'sigint', sequence: 'SIGINT' } });
  };

  let inputIter: AsyncIterator<Buffer> | null = null;
  let inputNext: Promise<IteratorResult<Buffer>> | null = null;
  let tickTimer: Timer | null = null;

  try {
    term.enter();

    if (tickMs > 0) {
      tickTimer = setInterval(() => {
        enqueue({ type: 'tick' });
      }, tickMs);
    }

    if (interactive) {
      process.stdout.on('resize', onResize);
      process.on('SIGINT', onSigint);

      process.stdin.setRawMode?.(true);
      process.stdin.resume();

      inputIter = process.stdin[
        Symbol.asyncIterator
      ]() as AsyncIterator<Buffer>;
      inputNext = inputIter.next();
    }

    term.draw((f) => options.view(state, f));

    let exit = false;

    while (!exit) {
      const wakePromise = wake();

      if (queue.length === 0) {
        if (interactive && inputNext) {
          await Promise.race([
            wakePromise,
            inputNext.then((r) => {
              if (r.done) return;
              for (const k of parseKeys(r.value)) {
                enqueue({ type: 'key', key: k });
              }
              inputNext = inputIter!.next();
            }),
          ]);
        } else {
          await wakePromise;
        }
      }

      let dirty = false;

      while (queue.length > 0) {
        const ev = queue.shift()!;

        if (options.shouldExit?.(state, ev)) {
          exit = true;
          break;
        }

        if (ev.type === 'key') {
          if (ev.key.name === 'sigint') {
            exit = true;
            break;
          }
          if (ev.key.name === 'char' && ev.key.char === 'q') {
            exit = true;
            break;
          }
          if (ev.key.sequence === '\u0003') {
            exit = true;
            break;
          }
        }

        const res = options.update?.(state, ev);

        if (typeof res === 'boolean') {
          dirty ||= res;
        } else if (res !== undefined) {
          state = res;
          dirty = true;
        } else {
          dirty ||= ev.type !== 'tick' ? true : redrawOnTick;
        }
      }

      if (!exit && dirty) {
        term.draw((f) => options.view(state, f));
      }
    }

    return state;
  } finally {
    try {
      if (tickTimer) clearInterval(tickTimer);

      process.stdout.off('resize', onResize);
      process.off('SIGINT', onSigint);

      process.stdin.setRawMode?.(false);
      process.stdin.pause();
    } catch {}

    term.exit();
  }
}

function parseKeys(chunk: Buffer): Key[] {
  const s = chunk.toString('utf8');
  const out: Key[] = [];

  let i = 0;
  while (i < s.length) {
    const ch = s[i];

    if (ch === '\u0003') {
      out.push({ name: 'ctrl_c', sequence: '\u0003', ctrl: true, char: 'c' });
      i++;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      out.push({ name: 'enter', sequence: ch });
      i++;
      continue;
    }

    if (ch === '\t') {
      out.push({ name: 'tab', sequence: ch });
      i++;
      continue;
    }

    if (ch === '\u007f') {
      out.push({ name: 'backspace', sequence: ch });
      i++;
      continue;
    }

    if (ch === '\u001b') {
      const next = s.slice(i);

      if (next.startsWith('\u001b[A')) {
        out.push({ name: 'up', sequence: '\u001b[A' });
        i += 3;
        continue;
      }
      if (next.startsWith('\u001b[B')) {
        out.push({ name: 'down', sequence: '\u001b[B' });
        i += 3;
        continue;
      }
      if (next.startsWith('\u001b[C')) {
        out.push({ name: 'right', sequence: '\u001b[C' });
        i += 3;
        continue;
      }
      if (next.startsWith('\u001b[D')) {
        out.push({ name: 'left', sequence: '\u001b[D' });
        i += 3;
        continue;
      }

      out.push({ name: 'escape', sequence: '\u001b' });
      i++;
      continue;
    }

    out.push({ name: 'char', sequence: ch, char: ch });
    i++;
  }

  return out;
}
