import {
  Block,
  Constraint,
  Layout,
  Paragraph,
  Tabs,
  List,
  Table,
  lineFrom,
  runApp,
  type Line,
} from '../core/mod';

type State = {
  tab: number;
  selected: number;
};

const tabTitles: Line[] = [
  lineFrom('Overview'),
  lineFrom('Details'),
  lineFrom('Settings'),
];

const listItems = Array.from({ length: 50 }, (_, i) => `Item ${i + 1}`);

await runApp<State>({
  initialState: { tab: 0, selected: 0 },
  tickMs: 0,
  redrawOnTick: false,
  update(state, ev) {
    if (ev.type !== 'key') return false;

    if (ev.key.name === 'left') {
      state.tab = Math.max(0, state.tab - 1);
      return true;
    }

    if (ev.key.name === 'right') {
      state.tab = Math.min(tabTitles.length - 1, state.tab + 1);
      return true;
    }

    if (ev.key.name === 'up') {
      state.selected = Math.max(0, state.selected - 1);
      return true;
    }

    if (ev.key.name === 'down') {
      state.selected = Math.min(listItems.length - 1, state.selected + 1);
      return true;
    }

    return false;
  },
  view(state, f) {
    const size = f.size();

    const [tabsArea, mainArea, footerArea] = Layout.vertical([
      Constraint.length(2),
      Constraint.fill(),
      Constraint.length(3),
    ])
      .withSpacing(1)
      .split(size);

    const tabsBlock = new Block({ borderStyle: { fg: 'brightBlack' } });
    f.renderWidget(tabsBlock, tabsArea);

    f.renderWidget(
      new Tabs(tabTitles, {
        selected: state.tab,
        highlightStyle: { fg: 'cyan', bold: true },
      }),
      tabsBlock.inner(tabsArea),
    );

    const [left, right] = Layout.horizontal([
      Constraint.ratio(1, 3),
      Constraint.ratio(2, 3),
    ])
      .withSpacing(1)
      .split(mainArea);

    const listBlock = new Block({
      title: 'List',
      borderStyle: { fg: 'brightBlack' },
    });
    f.renderWidget(listBlock, left);

    f.renderWidget(
      new List(listItems, {
        selected: state.selected,
        highlightStyle: { fg: 'cyan' },
      }),
      listBlock.inner(left),
    );

    const rightBlock = new Block({
      title: 'Table',
      borderStyle: { fg: 'brightBlack' },
    });
    f.renderWidget(rightBlock, right);

    const rows = listItems
      .slice(0, 12)
      .map((name, idx) => [
        `${idx + 1}`,
        name,
        state.tab === 0 ? 'ok' : state.tab === 1 ? 'more' : 'cfg',
      ]);

    f.renderWidget(
      new Table({
        header: ['#', 'Name', 'Mode'],
        rows,
        headerStyle: { fg: 'cyan', bold: true },
        columnSpacing: 2,
      }),
      rightBlock.inner(right),
    );

    const footerBlock = new Block({ borderStyle: { fg: 'brightBlack' } });
    f.renderWidget(footerBlock, footerArea);

    const footerText =
      'Arrows: move selection / switch tabs\n' + "Press 'q' to quit.";

    f.renderWidget(
      new Paragraph(footerText, { style: { fg: 'white' } }),
      footerBlock.inner(footerArea),
    );
  },
});
