import {
  DEFAULT_STYLE,
  type Buffer,
  type Rect,
  type Style,
} from './primitives';
import { type Line, writeLine, writeString } from './text';

export interface Widget {
  render(area: Rect, buf: Buffer): void;
}

export type Borders = {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
};

export class Block implements Widget {
  title?: string;
  style?: Style;
  borderStyle?: Style;
  borders: Required<Borders> = {
    top: true,
    right: true,
    bottom: true,
    left: true,
  };

  constructor(init?: Partial<Block>) {
    Object.assign(this, init);
  }

  inner(area: Rect): Rect {
    const left = this.borders.left ? 1 : 0;
    const right = this.borders.right ? 1 : 0;
    const top = this.borders.top ? 1 : 0;
    const bottom = this.borders.bottom ? 1 : 0;

    return {
      x: area.x + left,
      y: area.y + top,
      width: Math.max(0, area.width - left - right),
      height: Math.max(0, area.height - top - bottom),
    };
  }

  render(area: Rect, buf: Buffer): void {
    const a = buf.slice(area);
    if (a.width === 0 || a.height === 0) return;

    const borderStyle = this.borderStyle ?? this.style;

    const top = this.borders.top;
    const right = this.borders.right;
    const bottom = this.borders.bottom;
    const left = this.borders.left;

    const x0 = a.x;
    const y0 = a.y;
    const x1 = a.x + a.width - 1;
    const y1 = a.y + a.height - 1;

    if (top) {
      if (left) buf.set(x0, y0, '┌', borderStyle);
      if (right) buf.set(x1, y0, '┐', borderStyle);
      for (let x = x0 + (left ? 1 : 0); x <= x1 - (right ? 1 : 0); x++)
        buf.set(x, y0, '─', borderStyle);
    }

    if (bottom && a.height >= 2) {
      if (left) buf.set(x0, y1, '└', borderStyle);
      if (right) buf.set(x1, y1, '┘', borderStyle);
      for (let x = x0 + (left ? 1 : 0); x <= x1 - (right ? 1 : 0); x++)
        buf.set(x, y1, '─', borderStyle);
    }

    if (left) {
      for (let y = y0 + (top ? 1 : 0); y <= y1 - (bottom ? 1 : 0); y++)
        buf.set(x0, y, '│', borderStyle);
    }

    if (right && a.width >= 2) {
      for (let y = y0 + (top ? 1 : 0); y <= y1 - (bottom ? 1 : 0); y++)
        buf.set(x1, y, '│', borderStyle);
    }

    if (this.title && top && a.width >= 4) {
      const title = ` ${this.title} `;
      const max = a.width - (left ? 1 : 0) - (right ? 1 : 0);
      const shown =
        title.length > max ? title.slice(0, Math.max(0, max - 1)) + '…' : title;
      const start = x0 + (left ? 1 : 0);
      const endX = x1 - (right ? 1 : 0) + 1;
      writeString(buf, start, y0, shown, borderStyle ?? DEFAULT_STYLE, endX);
    }
  }
}

export class Paragraph implements Widget {
  text: string;
  style?: Style;
  wrap: boolean = true;

  constructor(text: string, init?: Partial<Paragraph>) {
    this.text = text;
    Object.assign(this, init);
  }

  render(area: Rect, buf: Buffer): void {
    const a = buf.slice(area);
    if (a.width === 0 || a.height === 0) return;

    const style = this.style ?? DEFAULT_STYLE;

    const lines = this.wrap
      ? wrapText(this.text, a.width)
      : this.text.split('\n');

    for (let i = 0; i < a.height; i++) {
      const line = lines[i] ?? '';
      writeString(buf, a.x, a.y + i, line, style, a.x + a.width);
    }
  }
}

export type ListItem = string | Line;

export class List implements Widget {
  items: ListItem[];
  selected: number = 0;
  style?: Style;
  highlightStyle?: Style;

  constructor(items: ListItem[], init?: Partial<List>) {
    this.items = items;
    Object.assign(this, init);
  }

  render(area: Rect, buf: Buffer): void {
    const a = buf.slice(area);
    if (a.width === 0 || a.height === 0) return;

    const baseStyle = this.style ?? DEFAULT_STYLE;
    const hl = this.highlightStyle ?? baseStyle;

    const markerWidth = a.width >= 2 ? 2 : 1;
    const contentX = a.x + markerWidth;
    const contentEnd = a.x + a.width;

    const maxVisible = a.height;
    let offset = 0;
    if (this.selected >= maxVisible) offset = this.selected - maxVisible + 1;

    for (let row = 0; row < a.height; row++) {
      const idx = row + offset;
      const y = a.y + row;
      if (idx >= this.items.length) break;

      const isSelected = idx === this.selected;
      const st = isSelected ? hl : baseStyle;

      if (markerWidth === 2) {
        buf.set(a.x, y, isSelected ? '>' : ' ', st);
        buf.set(a.x + 1, y, ' ', st);
      } else {
        buf.set(a.x, y, isSelected ? '>' : ' ', st);
      }

      const item = this.items[idx];

      if (typeof item === 'string') {
        writeString(buf, contentX, y, item, st, contentEnd);
      } else {
        const l = isSelected
          ? item.map((s) => ({ content: s.content, style: hl }))
          : item;
        writeLine(buf, contentX, y, l, contentEnd - contentX, st);
      }
    }
  }
}

export class Tabs implements Widget {
  titles: Line[];
  selected: number = 0;
  style?: Style;
  highlightStyle?: Style;

  constructor(titles: Line[], init?: Partial<Tabs>) {
    this.titles = titles;
    Object.assign(this, init);
  }

  render(area: Rect, buf: Buffer): void {
    const a = buf.slice(area);
    if (a.width === 0 || a.height === 0) return;

    const baseStyle = this.style ?? DEFAULT_STYLE;
    const hl = this.highlightStyle ?? baseStyle;

    const endX = a.x + a.width;
    let cx = a.x;

    for (let i = 0; i < this.titles.length; i++) {
      if (cx >= endX) break;

      const isSelected = i === this.selected;
      const st = isSelected ? hl : baseStyle;

      if (cx < endX) {
        buf.set(cx, a.y, ' ', st);
        cx++;
      }

      cx = writeLine(buf, cx, a.y, this.titles[i], endX - cx, st);

      if (cx < endX) {
        buf.set(cx, a.y, ' ', st);
        cx++;
      }

      if (i !== this.titles.length - 1 && cx < endX) {
        buf.set(cx, a.y, '|', baseStyle);
        cx++;
      }
    }
  }
}

export type TableOptions = {
  header?: string[];
  rows: string[][];
  headerStyle?: Style;
  style?: Style;
  columnSpacing?: number;
};

export class Table implements Widget {
  header?: string[];
  rows: string[][];
  headerStyle?: Style;
  style?: Style;
  columnSpacing: number = 1;

  constructor(options: TableOptions) {
    this.header = options.header;
    this.rows = options.rows;
    this.headerStyle = options.headerStyle;
    this.style = options.style;
    if (options.columnSpacing !== undefined)
      this.columnSpacing = options.columnSpacing;
  }

  render(area: Rect, buf: Buffer): void {
    const a = buf.slice(area);
    if (a.width === 0 || a.height === 0) return;

    const baseStyle = this.style ?? DEFAULT_STYLE;
    const headerStyle = this.headerStyle ?? baseStyle;

    const cols = Math.max(
      this.header?.length ?? 0,
      ...this.rows.map((r) => r.length),
    );

    if (cols === 0) return;

    const s = Math.max(0, this.columnSpacing | 0);
    const spacingTotal = cols > 1 ? s * (cols - 1) : 0;
    const available = Math.max(0, a.width - spacingTotal);

    const widths = Array.from({ length: cols }, () => 1);
    for (let c = 0; c < cols; c++) {
      let w = 1;
      if (this.header && this.header[c])
        w = Math.max(w, Bun.stringWidth(this.header[c]));
      for (const row of this.rows) {
        if (row[c]) w = Math.max(w, Bun.stringWidth(row[c]));
      }
      widths[c] = w;
    }

    let sum = widths.reduce((acc, w) => acc + w, 0);
    if (sum > available) {
      let over = sum - available;
      for (let c = cols - 1; c >= 0 && over > 0; c--) {
        const reducible = Math.max(0, widths[c] - 1);
        const d = Math.min(reducible, over);
        widths[c] -= d;
        over -= d;
      }
    }

    let y = a.y;
    const endY = a.y + a.height;

    if (this.header && y < endY) {
      renderRow(
        buf,
        a.x,
        y,
        a.x + a.width,
        this.header,
        widths,
        s,
        headerStyle,
      );
      y++;
    }

    for (let r = 0; r < this.rows.length && y < endY; r++) {
      renderRow(buf, a.x, y, a.x + a.width, this.rows[r], widths, s, baseStyle);
      y++;
    }
  }
}

function renderRow(
  buf: Buffer,
  x: number,
  y: number,
  endX: number,
  row: string[],
  widths: number[],
  spacing: number,
  style: Style,
): void {
  let cx = x;

  for (let c = 0; c < widths.length; c++) {
    if (cx >= endX) break;

    const cell = row[c] ?? '';
    const colEnd = Math.min(endX, cx + widths[c]);
    writeString(buf, cx, y, cell, style, colEnd);
    cx = colEnd;

    if (c !== widths.length - 1) {
      for (let i = 0; i < spacing && cx < endX; i++) {
        buf.set(cx, y, ' ', style);
        cx++;
      }
    }
  }
}

function wrapText(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  let lineWidth = 0;

  for (const part of text.split(/(\s+)/)) {
    if (part === '') continue;

    if (part.includes('\n')) {
      const pieces = part.split('\n');
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];
        if (piece) {
          const w = Bun.stringWidth(piece);
          if (lineWidth + w > width && lineWidth > 0) {
            out.push(line);
            line = '';
            lineWidth = 0;
          }
          if (w <= width) {
            line += piece;
            lineWidth += w;
          }
        }
        if (i !== pieces.length - 1) {
          out.push(line);
          line = '';
          lineWidth = 0;
        }
      }
      continue;
    }

    const w = Bun.stringWidth(part);
    if (w > width) {
      if (lineWidth > 0) {
        out.push(line);
        line = '';
        lineWidth = 0;
      }
      out.push(part);
      continue;
    }

    if (lineWidth + w > width && lineWidth > 0) {
      out.push(line);
      line = '';
      lineWidth = 0;
    }

    line += part;
    lineWidth += w;
  }

  if (line !== '') out.push(line);

  return out;
}
