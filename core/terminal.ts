import {
  Buffer,
  DEFAULT_STYLE,
  type Rect,
  rect,
  type Style,
} from './primitives';
import type { Widget } from './widgets';

export class Frame {
  readonly buffer: Buffer;

  constructor(buffer: Buffer) {
    this.buffer = buffer;
  }

  size(): Rect {
    return rect(0, 0, this.buffer.width, this.buffer.height);
  }

  renderWidget(widget: Widget, area: Rect): void {
    widget.render(area, this.buffer);
  }
}

export class Terminal {
  #out: NodeJS.WriteStream;
  #prev: Buffer | null = null;
  #entered = false;

  constructor(out: NodeJS.WriteStream = process.stdout) {
    this.#out = out;
  }

  enter(): void {
    if (this.#entered) return;
    this.#entered = true;

    this.#out.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
  }

  exit(): void {
    if (!this.#entered) return;
    this.#entered = false;

    this.#out.write('\x1b[0m\x1b[?25h\x1b[?1049l');
    this.#prev = null;
  }

  draw(fn: (frame: Frame) => void): void {
    const w = this.#out.columns ?? 80;
    const h = this.#out.rows ?? 24;

    const buf = new Buffer(w, h);
    buf.clear(DEFAULT_STYLE);

    const frame = new Frame(buf);
    fn(frame);

    this.#render(buf);
    this.#prev = buf.clone();
  }

  #render(next: Buffer): void {
    if (
      !this.#prev ||
      this.#prev.width !== next.width ||
      this.#prev.height !== next.height
    ) {
      this.#fullRender(next);
      return;
    }

    const prev = this.#prev;

    const out: string[] = [];

    let cursorX = -1;
    let cursorY = -1;
    let currentStyleKey = '';

    for (let y = 0; y < next.height; y++) {
      let x = 0;
      while (x < next.width) {
        const i = y * next.width + x;
        const n = next.cells[i];

        if (n.skip) {
          x++;
          continue;
        }

        const p = prev.cells[i];

        if (
          n.symbol === p.symbol &&
          stylesEqual(n.style, p.style) &&
          n.skip === p.skip
        ) {
          x++;
          continue;
        }

        const runX = x;
        const runStyleKey = styleToKey(n.style);

        let text = '';
        let runWidth = 0;

        while (x < next.width) {
          const ii = y * next.width + x;
          const nn = next.cells[ii];

          if (nn.skip) {
            x++;
            continue;
          }

          const pp = prev.cells[ii];

          if (styleToKey(nn.style) !== runStyleKey) break;
          if (
            nn.symbol === pp.symbol &&
            stylesEqual(nn.style, pp.style) &&
            nn.skip === pp.skip
          )
            break;

          const sym = nn.symbol || ' ';
          text += sym;

          const w = Bun.stringWidth(sym);
          const dw = w <= 0 ? 1 : w;
          runWidth += dw;
          x += dw;
        }

        if (text.length === 0) {
          x++;
          continue;
        }

        if (cursorY !== y || cursorX !== runX) {
          out.push(`\x1b[${y + 1};${runX + 1}H`);
          cursorY = y;
          cursorX = runX;
        }

        if (runStyleKey !== currentStyleKey) {
          out.push(styleToAnsi(n.style));
          currentStyleKey = runStyleKey;
        }

        out.push(text);
        cursorX += runWidth;
      }
    }

    out.push('\x1b[0m');
    this.#out.write(out.join(''));
  }

  #fullRender(buf: Buffer): void {
    this.#out.write('\x1b[H\x1b[0m');

    let currentStyleKey = '';

    for (let y = 0; y < buf.height; y++) {
      for (let x = 0; x < buf.width; x++) {
        const c = buf.cells[y * buf.width + x];
        if (c.skip) continue;

        const styleKey = styleToKey(c.style);
        if (styleKey !== currentStyleKey) {
          this.#out.write(styleToAnsi(c.style));
          currentStyleKey = styleKey;
        }

        this.#out.write(c.symbol || ' ');
      }

      if (y !== buf.height - 1) this.#out.write('\n');
    }

    this.#out.write('\x1b[0m');
  }
}

function stylesEqual(a: Style, b: Style): boolean {
  return (
    (a.fg ?? 'default') === (b.fg ?? 'default') &&
    (a.bg ?? 'default') === (b.bg ?? 'default') &&
    !!a.bold === !!b.bold &&
    !!a.dim === !!b.dim &&
    !!a.italic === !!b.italic &&
    !!a.underline === !!b.underline &&
    !!a.reverse === !!b.reverse
  );
}

function styleToKey(style: Style): string {
  return [
    style.fg ?? 'default',
    style.bg ?? 'default',
    style.bold ? '1' : '0',
    style.dim ? '1' : '0',
    style.italic ? '1' : '0',
    style.underline ? '1' : '0',
    style.reverse ? '1' : '0',
  ].join('|');
}

function styleToAnsi(style: Style): string {
  const codes: number[] = [0];

  if (style.bold) codes.push(1);
  if (style.dim) codes.push(2);
  if (style.italic) codes.push(3);
  if (style.underline) codes.push(4);
  if (style.reverse) codes.push(7);

  if (style.fg && style.fg !== 'default')
    codes.push(colorToSgr(style.fg, false));
  if (style.bg && style.bg !== 'default')
    codes.push(colorToSgr(style.bg, true));

  return `\x1b[${codes.join(';')}m`;
}

function colorToSgr(color: string, isBg: boolean): number {
  const base = isBg ? 40 : 30;
  const brightBase = isBg ? 100 : 90;

  switch (color) {
    case 'black':
      return base + 0;
    case 'red':
      return base + 1;
    case 'green':
      return base + 2;
    case 'yellow':
      return base + 3;
    case 'blue':
      return base + 4;
    case 'magenta':
      return base + 5;
    case 'cyan':
      return base + 6;
    case 'white':
      return base + 7;
    case 'brightBlack':
      return brightBase + 0;
    case 'brightRed':
      return brightBase + 1;
    case 'brightGreen':
      return brightBase + 2;
    case 'brightYellow':
      return brightBase + 3;
    case 'brightBlue':
      return brightBase + 4;
    case 'brightMagenta':
      return brightBase + 5;
    case 'brightCyan':
      return brightBase + 6;
    case 'brightWhite':
      return brightBase + 7;
    default:
      return isBg ? 49 : 39;
  }
}
