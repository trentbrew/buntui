export type Color =
  | 'default'
  | 'black'
  | 'red'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'magenta'
  | 'cyan'
  | 'white'
  | 'brightBlack'
  | 'brightRed'
  | 'brightGreen'
  | 'brightYellow'
  | 'brightBlue'
  | 'brightMagenta'
  | 'brightCyan'
  | 'brightWhite';

export type Style = {
  fg?: Color;
  bg?: Color;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
  reverse?: boolean;
};

export const DEFAULT_STYLE: Style = Object.freeze({});

export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function rect(
  x: number,
  y: number,
  width: number,
  height: number,
): Rect {
  return { x, y, width, height };
}

export type Cell = {
  symbol: string;
  style: Style;
  skip: boolean;
};

export function makeCell(
  symbol: string = ' ',
  style: Style = DEFAULT_STYLE,
): Cell {
  return { symbol, style, skip: false };
}

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: 'grapheme',
});

export function graphemes(input: string): string[] {
  return Array.from(graphemeSegmenter.segment(input), (s) => s.segment);
}

export class Buffer {
  readonly width: number;
  readonly height: number;
  readonly cells: Cell[];

  constructor(width: number, height: number) {
    if (width < 0 || height < 0)
      throw new Error('Buffer: width/height must be >= 0');
    this.width = width;
    this.height = height;
    this.cells = Array.from({ length: width * height }, () => makeCell());
  }

  clone(): Buffer {
    const b = new Buffer(this.width, this.height);
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      b.cells[i] = { symbol: c.symbol, style: c.style, skip: c.skip };
    }
    return b;
  }

  clear(style: Style = DEFAULT_STYLE): void {
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] = { symbol: ' ', style, skip: false };
    }
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  get(x: number, y: number): Cell {
    if (!this.inBounds(x, y)) return makeCell();
    return this.cells[this.index(x, y)];
  }

  set(
    x: number,
    y: number,
    symbol: string,
    style: Style = DEFAULT_STYLE,
  ): void {
    if (!this.inBounds(x, y)) return;

    const w = Bun.stringWidth(symbol);

    if (w <= 0) {
      this.cells[this.index(x, y)] = { symbol: ' ', style, skip: false };
      return;
    }

    this.cells[this.index(x, y)] = { symbol, style, skip: false };

    if (w === 2) {
      const x2 = x + 1;
      if (this.inBounds(x2, y)) {
        this.cells[this.index(x2, y)] = { symbol: '', style, skip: true };
      }
    }
  }

  setString(
    x: number,
    y: number,
    text: string,
    style: Style = DEFAULT_STYLE,
  ): void {
    if (!this.inBounds(x, y)) return;

    let cx = x;
    for (const g of graphemes(text)) {
      if (cx >= this.width) break;
      const w = Bun.stringWidth(g);
      if (w <= 0) continue;
      if (w === 2 && cx + 1 >= this.width) break;
      this.set(cx, y, g, style);
      cx += w;
    }
  }

  slice(area: Rect): Rect {
    const x = Math.max(0, Math.min(this.width, area.x));
    const y = Math.max(0, Math.min(this.height, area.y));

    const w = Math.max(0, Math.min(this.width - x, area.width));
    const h = Math.max(0, Math.min(this.height - y, area.height));

    return { x, y, width: w, height: h };
  }
}
