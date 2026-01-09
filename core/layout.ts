import type { Rect } from './primitives';

export type Direction = 'horizontal' | 'vertical';

export type Constraint =
  | { kind: 'length'; value: number }
  | { kind: 'percentage'; value: number }
  | { kind: 'ratio'; numerator: number; denominator: number }
  | { kind: 'min'; value: number }
  | { kind: 'max'; value: number }
  | { kind: 'fill' };

export const Constraint = {
  length(value: number): Constraint {
    return { kind: 'length', value };
  },
  percentage(value: number): Constraint {
    return { kind: 'percentage', value };
  },
  ratio(numerator: number, denominator: number): Constraint {
    return { kind: 'ratio', numerator, denominator };
  },
  min(value: number): Constraint {
    return { kind: 'min', value };
  },
  max(value: number): Constraint {
    return { kind: 'max', value };
  },
  fill(): Constraint {
    return { kind: 'fill' };
  },
} as const;

export class Layout {
  direction: Direction = 'vertical';
  constraints: Constraint[] = [];
  margin = 0;
  spacing = 0;

  static vertical(constraints: Constraint[]): Layout {
    const l = new Layout();
    l.direction = 'vertical';
    l.constraints = constraints;
    return l;
  }

  static horizontal(constraints: Constraint[]): Layout {
    const l = new Layout();
    l.direction = 'horizontal';
    l.constraints = constraints;
    return l;
  }

  withMargin(margin: number): Layout {
    this.margin = margin;
    return this;
  }

  withSpacing(spacing: number): Layout {
    this.spacing = spacing;
    return this;
  }

  split(area: Rect): Rect[] {
    const m = Math.max(0, this.margin | 0);
    const s = Math.max(0, this.spacing | 0);

    const inner: Rect = {
      x: area.x + m,
      y: area.y + m,
      width: Math.max(0, area.width - m * 2),
      height: Math.max(0, area.height - m * 2),
    };

    const rawTotal = this.direction === 'vertical' ? inner.height : inner.width;
    const totalSpacing =
      this.constraints.length > 1 ? s * (this.constraints.length - 1) : 0;
    const total = Math.max(0, rawTotal - totalSpacing);
    const sizes = this.constraints.map((c) => {
      switch (c.kind) {
        case 'length':
          return Math.max(0, c.value | 0);
        case 'percentage':
          return Math.max(0, Math.floor((total * c.value) / 100));
        case 'ratio': {
          const d = c.denominator === 0 ? 1 : c.denominator;
          return Math.max(0, Math.floor((total * c.numerator) / d));
        }
        case 'min':
          return Math.max(0, c.value | 0);
        case 'max':
          return 0;
        case 'fill':
          return 0;
      }
    });

    let used = sizes.reduce((a, b) => a + b, 0);

    if (used > total) {
      let over = used - total;
      for (let i = sizes.length - 1; i >= 0 && over > 0; i--) {
        const reducible = Math.min(sizes[i], over);
        sizes[i] -= reducible;
        over -= reducible;
      }
      used = sizes.reduce((a, b) => a + b, 0);
    }

    let remaining = Math.max(0, total - used);

    const flex = this.constraints
      .map((c, i) => (c.kind === 'fill' || c.kind === 'max' ? i : -1))
      .filter((i) => i !== -1);

    let flexIndexes = flex;

    while (remaining > 0 && flexIndexes.length > 0) {
      const share = Math.max(1, Math.floor(remaining / flexIndexes.length));
      const nextFlex: number[] = [];

      for (const i of flexIndexes) {
        const c = this.constraints[i];
        const cap =
          c.kind === 'max'
            ? Math.max(0, (c.value | 0) - sizes[i])
            : Number.POSITIVE_INFINITY;
        if (cap <= 0) continue;

        const add = Math.min(share, remaining, cap);
        sizes[i] += add;
        remaining -= add;

        const remainingCap =
          c.kind === 'max'
            ? Math.max(0, (c.value | 0) - sizes[i])
            : Number.POSITIVE_INFINITY;
        if (remainingCap > 0) nextFlex.push(i);

        if (remaining <= 0) break;
      }

      flexIndexes = nextFlex;
    }

    const rects: Rect[] = [];

    let offset = 0;
    for (let idx = 0; idx < sizes.length; idx++) {
      const size = sizes[idx];
      if (this.direction === 'vertical') {
        rects.push({
          x: inner.x,
          y: inner.y + offset,
          width: inner.width,
          height: size,
        });
      } else {
        rects.push({
          x: inner.x + offset,
          y: inner.y,
          width: size,
          height: inner.height,
        });
      }

      offset += size;
      if (idx !== sizes.length - 1) offset += s;
    }

    return rects;
  }
}
