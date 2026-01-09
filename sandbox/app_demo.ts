import { Block, Constraint, Layout, Paragraph, runApp } from '../core/mod';

type State = {
  ticks: number;
  lastKey: string;
  size: { cols: number; rows: number };
};

const initial: State = {
  ticks: 0,
  lastKey: '(none)',
  size: { cols: process.stdout.columns ?? 80, rows: process.stdout.rows ?? 24 },
};

await runApp<State>({
  initialState: initial,
  tickMs: 200,
  redrawOnTick: true,
  update(state, ev) {
    if (ev.type === 'tick') {
      state.ticks++;
      return true;
    }

    if (ev.type === 'resize') {
      state.size = { cols: ev.cols, rows: ev.rows };
      return true;
    }

    if (ev.type === 'key') {
      state.lastKey =
        ev.key.name === 'char' ? JSON.stringify(ev.key.char) : ev.key.name;
      return true;
    }
  },
  view(state, f) {
    const size = f.size();

    const [header, body] = Layout.vertical([
      Constraint.length(3),
      Constraint.fill(),
    ]).split(size);

    const headerBlock = new Block({
      title: 'buntui app loop',
      borderStyle: { fg: 'cyan', bold: true },
    });
    f.renderWidget(headerBlock, header);

    const bodyBlock = new Block({ borderStyle: { fg: 'brightBlack' } });
    f.renderWidget(bodyBlock, body);

    const inner = bodyBlock.inner(body);

    const text =
      `ticks: ${state.ticks}\n` +
      `lastKey: ${state.lastKey}\n` +
      `size: ${state.size.cols}x${state.size.rows}\n\n` +
      'Press keys to update, resize to redraw.\n' +
      "Press 'q' to quit (or Ctrl-C).";

    f.renderWidget(new Paragraph(text, { style: { fg: 'white' } }), inner);
  },
});
