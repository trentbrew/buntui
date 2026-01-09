import {
  Block,
  Constraint,
  Layout,
  Paragraph,
  Terminal,
  type Frame,
} from '../core/mod';

const term = new Terminal();

function renderOnce(): void {
  term.draw((f: Frame) => {
    const size = f.size();

    const [header, body] = Layout.vertical([
      Constraint.length(3),
      Constraint.fill(),
    ]).split(size);

    const headerBlock = new Block({
      title: 'buntui',
      borderStyle: { fg: 'cyan', bold: true },
    });
    f.renderWidget(headerBlock, header);

    const text =
      'This is a minimal proof-of-concept.\n\n' +
      '- Buffer + widgets\n' +
      '- Layout constraints\n' +
      '- Full redraw + diff rendering\n\n' +
      "Press 'q' to quit.";

    const bodyBlock = new Block({ borderStyle: { fg: 'brightBlack' } });
    f.renderWidget(bodyBlock, body);

    const inner = bodyBlock.inner(body);

    f.renderWidget(new Paragraph(text, { style: { fg: 'white' } }), inner);
  });
}

try {
  const interactive = !!process.stdout.isTTY && !!process.stdin.isTTY;

  term.enter();
  renderOnce();

  if (interactive) {
    const onResize = () => renderOnce();
    process.stdout.on('resize', onResize);

    process.stdin.setRawMode?.(true);
    process.stdin.resume();

    for await (const chunk of process.stdin) {
      const s = chunk.toString('utf8');
      if (s === 'q' || s === '\u0003') break;
    }

    process.stdout.off('resize', onResize);
    process.stdin.setRawMode?.(false);
    process.stdin.pause();
  }
} finally {
  term.exit();
}
