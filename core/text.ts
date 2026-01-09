import {
  DEFAULT_STYLE,
  graphemes,
  type Buffer,
  type Style,
} from './primitives';

export type Span = {
  content: string;
  style?: Style;
};

export type Line = Span[];

export function span(content: string, style?: Style): Span {
  return { content, style };
}

export function line(...spans: Span[]): Line {
  return spans;
}

export function lineFrom(text: string, style?: Style): Line {
  return [span(text, style)];
}

export function lineWidth(l: Line): number {
  let w = 0;
  for (const s of l) w += Bun.stringWidth(s.content);
  return w;
}

export function writeLine(
  buf: Buffer,
  x: number,
  y: number,
  l: Line,
  maxWidth: number,
  baseStyle?: Style,
): number {
  const end = x + Math.max(0, maxWidth | 0);

  let cx = x;
  for (const s of l) {
    if (cx >= end) break;
    const st = s.style ?? baseStyle ?? DEFAULT_STYLE;
    cx = writeString(buf, cx, y, s.content, st, end);
  }

  return cx;
}

export function writeString(
  buf: Buffer,
  x: number,
  y: number,
  text: string,
  style: Style,
  endX: number,
): number {
  let cx = x;

  for (const g of graphemes(text)) {
    if (cx >= endX) break;

    const w = Bun.stringWidth(g);
    if (w <= 0) continue;

    if (w === 2 && cx + 1 >= endX) break;

    buf.set(cx, y, g, style);
    cx += w;
  }

  return cx;
}
