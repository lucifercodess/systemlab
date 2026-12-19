import { catalog, place, size, pageTitle, summary, app } from './domain.js';
import { uid, esc, clamp, validate, clonePage } from './model.js';
const columns = {
  name: 'Name',
  type: 'Category',
  x: 'X',
  y: 'Y',
  locked: 'Position locked',
  notes: 'Notes',
  capacity: 'Capacity per instance',
  replicas: 'Instances',
  zone: 'Zone',
  finish: 'Finish',
  w: 'Width',
  h: 'Depth',
  rotation: 'Angle',
};
export function inventory(doc) {
  return doc.pages.flatMap((p, i) =>
    p.nodes.map((n, j) => ({
      page: p,
      index: i,
      order: j,
      node: n,
      search: [
        p.name,
        n.name,
        n.notes,
        catalog[n.type].name,
        n.zone,
        n.finish,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
    })),
  );
}
function csvValue(value) {
  const raw = String(value ?? '');
  const safe =
    /^[=+@\-\t\r]/.test(raw) && typeof value !== 'number' ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function csv(rows) {
  const keys = Object.keys(columns).filter((k) =>
    rows.some((row) => Object.hasOwn(row.node, k)),
  );
  const lines = [[pageTitle, ...keys.map((k) => columns[k])]];
  for (const { page, node } of rows) {
    const values = keys.map((k) =>
      k === 'type' ? catalog[node.type].name : node[k],
    );
    lines.push([page.name, ...values]);
  }
  return lines.map((line) => line.map(csvValue).join(',')).join('\r\n');
}
export function filterRows(rows, { query, type, status, sort }) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const results = rows.filter(({ node, search }) => {
    if (type && node.type !== type) return false;
    if (status === 'locked' && !node.locked) return false;
    if (status === 'free' && node.locked) return false;
    if (status === 'empty' && node.notes.trim()) return false;
    return words.every((word) => search.includes(word));
  });
  return results.sort((a, b) => {
    if (sort === 'order') return a.index - b.index || a.order - b.order;
    if (sort === 'name')
      return a.node.name.localeCompare(b.node.name, undefined, {
        numeric: true,
      });
    if (sort === 'type')
      return catalog[a.node.type].name.localeCompare(
        catalog[b.node.type].name,
      );
    return a.node[sort] - b.node[sort];
  });
}
function interval(n, axis) {
  const radius = size(n)[axis === 'x' ? 0 : 1] / 2;
  return {
    start: n[axis] - radius,
    end: n[axis] + radius,
    length: 2 * radius,
  };
}
export function arrange(nodes, page, axis, style) {
  const movable = nodes.filter((n) => !n.locked);
  if (movable.length < 2) throw Error('Select at least two unlocked items');
  const items = movable
    .map((n) => ({ n, ...interval(n, axis) }))
    .sort((a, b) => a.start - b.start);
  const start = items[0].start;
  const end = Math.max(...items.map((item) => item.end));
  const total = items.reduce((sum, i) => sum + i.length, 0);
  const gap = (end - start - total) / (items.length - 1);
  let cursor = start;
  for (const item of items) {
    const { n, length } = item;
    switch (style) {
      case 'start':
        n[axis] = start + length / 2;
        break;
      case 'end':
        n[axis] = end - length / 2;
        break;
      case 'center':
        n[axis] = (start + end) / 2;
        break;
      case 'space':
        n[axis] = cursor + length / 2;
        cursor += length + gap;
        break;
      default:
        throw Error('Unknown alignment');
    }
    place(n, page);
  }
}
export function offset(nodes, page, dx, dy) {
  for (const n of nodes) {
    if (n.locked) continue;
    n.x = clamp(n.x + dx, -99000, 99000);
    n.y = clamp(n.y + dy, -99000, 99000);
    place(n, page);
  }
}
export function copySelection(source, target, nodes) {
  const ids = new Map();
  const additions = [];
  for (const n of nodes) {
    const item = structuredClone(n);
    item.id = uid();
    ids.set(n.id, item.id);
    if (source === target) {
      item.x += 30;
      item.y += 30;
      item.name = item.name.slice(0, 64) + ' copy';
    }
    place(item, target);
    additions.push(item);
  }
  const edges = source.edges
    .filter((e) => ids.has(e.from) && ids.has(e.to))
    .map((e) => ({
      ...e,
      id: uid(),
      from: ids.get(e.from),
      to: ids.get(e.to),
    }));
  target.nodes.push(...additions);
  target.edges.push(...edges);
  return additions;
}
export function report(doc) {
  const findings = [];
  for (const page of doc.pages) {
    const add = (message, node) => findings.push({ message, page, node });
    const names = new Set();
    if (!page.nodes.length) add('Empty ' + pageTitle.toLowerCase());
    for (const n of page.nodes) {
      const key = n.name.toLowerCase().trim();
      if (names.has(key)) add('Repeated label', n);
      names.add(key);
      if (!n.name.trim()) add('Blank label', n);
      if (
        'capacity' in n &&
        !page.edges.some((e) => e.from === n.id || e.to === n.id)
      )
        add('No connections', n);
    }
    const ordered = page.nodes
      .map((node) => ({ node, ...interval(node, 'x') }))
      .sort((a, b) => a.start - b.start);
    for (let i = 0; i < ordered.length; i++) {
      const a = ordered[i];
      const ay = interval(a.node, 'y');
      for (let j = i + 1; j < ordered.length; j++) {
        const b = ordered[j];
        if (b.start >= a.end) break;
        const by = interval(b.node, 'y');
        if (by.start >= ay.end || by.end <= ay.start) continue;
        if (
          'finish' in a.node &&
          ['rug', 'note', 'key', 'journal', 'lamp'].some(
            (type) => type === a.node.type || type === b.node.type,
          )
        )
          continue;
        add('Overlaps ' + b.node.name, a.node);
        break;
      }
    }
  }
  return findings;
}
export function setupTools(ctx) {
  const {
    el,
    button,
    download,
    getDoc,
    getIndex,
    change,
    show,
    toast,
    openCopy,
  } = ctx;
  const modal = el(document.body, 'dialog', '', 'workspace');
  const title = el(modal, 'div', '', 'row');
  const heading = el(title, 'h2');
  const close = button(title, 'Close', () => modal.close());
  close.className = 'close';
  const body = el(modal, 'div', '', 'toolbody');
  const status = el(modal, 'p', '', 'status');
  function begin(name) {
    heading.textContent = name;
    body.replaceChildren();
    status.textContent = '';
    if (!modal.open) modal.showModal();
  }
  function dropdown(parent, title, values) {
    const label = el(parent, 'label', title);
    const input = el(label, 'select');
    for (const [key, text] of values) input.add(new Option(text, key));
    return input;
  }
  function go(page, node) {
    modal.close();
    show(getDoc().pages.indexOf(page), node?.id ?? null);
  }
  function inventoryPanel() {
    begin('Project inventory');
    const doc = getDoc();
    const rows = inventory(doc);
    const form = el(body, 'div', '', 'row');
    const search = el(form, 'input');
    search.placeholder = 'Search labels & notes';
    search.setAttribute('aria-label', 'Search labels and notes');
    const types = dropdown(form, 'Type', [
      ['', 'All types'],
      ...Object.entries(catalog).map(([k, v]) => [k, v.name]),
    ]);
    const state = dropdown(form, 'Show', [
      ['', 'Everything'],
      ['locked', 'Locked'],
      ['free', 'Unlocked'],
      ['empty', 'No notes'],
    ]);
    const order = dropdown(form, 'Sort by', [
      ['order', pageTitle],
      ['name', 'Label'],
      ['type', 'Type'],
      ['x', 'X position'],
      ['y', 'Y position'],
    ]);
    const tools = el(body, 'div', '', 'actions');
    const list = el(body, 'div', '', 'records');
    let results = [];
    function refresh() {
      results = filterRows(rows, {
        query: search.value,
        type: types.value,
        status: state.value,
        sort: order.value,
      });
      list.replaceChildren();
      for (const { page, node } of results) {
        const row = el(list, 'div', '', 'record');
        button(row, node.name, () => go(page, node));
        el(row, 'small', page.name);
        el(row, 'small', catalog[node.type].name);
        el(row, 'small', node.x + ' × ' + node.y);
        row.title = node.notes;
      }
      status.textContent = results.length + ' of ' + rows.length + ' items';
    }
    button(tools, 'Export filtered CSV', () =>
      download(csv(results), 'csv', 'text/csv'),
    );
    button(tools, 'Clear filters', () => {
      search.value = '';
      for (const input of [types, state, order]) input.selectedIndex = 0;
      refresh();
    });
    form.oninput = refresh;
    refresh();
    search.focus();
  }
  function audit() {
    begin('Layout review');
    const results = report(getDoc());
    el(
      body,
      'p',
      'Review possible layout issues. Deliberate overlaps can be left as they are.',
    );
    const list = el(body, 'div', '', 'records');
    for (const { page, node, message } of results) {
      const row = el(list, 'div', '', 'record');
      button(row, node?.name || page.name, () => go(page, node));
      el(row, 'small', page.name);
      el(row, 'span', message);
    }
    status.textContent = results.length
      ? results.length + ' observations'
      : 'No layout issues found';
  }
  function layout() {
    begin('Arrange selection');
    const doc = getDoc();
    const p = doc.pages[getIndex()];
    const checked = new Set();
    const actions = el(body, 'div', '', 'actions');
    const grid = el(body, 'div', '', 'picklist');
    const controls = el(body, 'div', '', 'actions');
    const labels = [];
    function update() {
      status.textContent =
        checked.size +
        ' selected · ' +
        [...checked].filter((n) => n.locked).length +
        ' locked';
      for (const [n, box] of labels) box.checked = checked.has(n);
    }
    button(actions, 'All', () => {
      p.nodes.forEach((n) => checked.add(n));
      update();
    });
    button(actions, 'None', () => {
      checked.clear();
      update();
    });
    const byType = dropdown(actions, 'Select type', [
      ['', 'Choose…'],
      ...Array.from(new Set(p.nodes.map((n) => n.type))).map((t) => [
        t,
        catalog[t].name,
      ]),
    ]);
    byType.onchange = () => {
      for (const n of p.nodes) if (n.type === byType.value) checked.add(n);
      update();
    };
    for (const n of p.nodes) {
      const label = el(grid, 'label');
      const box = el(label, 'input');
      box.type = 'checkbox';
      label.append((n.locked ? '◆ ' : '') + n.name);
      box.onchange = () => {
        if (box.checked) checked.add(n);
        else checked.delete(n);
        update();
      };
      labels.push([n, box]);
    }
    function commit(fn) {
      if (!checked.size) {
        status.textContent = 'Choose at least one item';
        return;
      }
      const nodes = p.nodes.filter((n) => checked.has(n));
      modal.close();
      change(() => fn(nodes), true);
    }
    el(
      body,
      'p',
      'Alignment and movement skip locked items. Copying includes links between selected endpoints where applicable.',
    );
    for (const [axis, styles] of [
      ['x', ['Left', 'Center X', 'Right', 'Space X']],
      ['y', ['Top', 'Center Y', 'Bottom', 'Space Y']],
    ]) {
      styles.forEach((label, i) =>
        button(controls, label, () =>
          commit((nodes) =>
            arrange(nodes, p, axis, ['start', 'center', 'end', 'space'][i]),
          ),
        ),
      );
    }
    const movement = el(body, 'div', '', 'actions');
    for (const [label, dx, dy] of [
      ['←', -20, 0],
      ['↑', 0, -20],
      ['↓', 0, 20],
      ['→', 20, 0],
    ]) {
      button(movement, label, () =>
        commit((nodes) => offset(nodes, p, dx, dy)),
      );
    }
    for (const locked of [true, false]) {
      button(movement, locked ? 'Lock' : 'Unlock', () =>
        commit((nodes) => nodes.forEach((n) => (n.locked = locked))),
      );
    }
    const transfer = el(body, 'div', '', 'row');
    const target = dropdown(
      transfer,
      'Copy into',
      doc.pages.map((sheet, i) => [String(i), sheet.name]),
    );
    target.selectedIndex = getIndex();
    button(transfer, 'Copy selected', () =>
      commit((nodes) =>
        copySelection(p, doc.pages[target.selectedIndex], nodes),
      ),
    );
    update();
  }
  function versions() {
    begin('Local versions');
    const doc = getDoc();
    const key = app + '.versions.' + doc.id;
    let entries = [];
    try {
      entries = JSON.parse(localStorage.getItem(key) || '[]');
      entries.forEach((entry) => validate(entry.doc));
    } catch {
      status.textContent = 'Unable to read versions on this device';
      return;
    }
    el(
      body,
      'p',
      'Keep named copies in this browser. Open a version as a separate project to preserve current work. Versions are separate from JSON exports.',
    );
    const form = el(body, 'div', '', 'row');
    const name = el(form, 'input');
    name.maxLength = 70;
    name.placeholder = 'Version name';
    const list = el(body, 'div', '', 'records');
    function write(next) {
      try {
        localStorage.setItem(key, JSON.stringify(next));
        entries = next;
        refresh();
      } catch {
        status.textContent =
          'Storage full. Export your project before continuing.';
      }
    }
    button(form, 'Save version', () => {
      const title = name.value.trim();
      if (!title) {
        status.textContent = 'Enter a name';
        return;
      }
      write([
        { title, time: Date.now(), doc: structuredClone(doc) },
        ...entries,
      ]);
      name.value = '';
    });
    function refresh() {
      list.replaceChildren();
      status.textContent = entries.length + ' saved versions';
      for (const item of entries) {
        const row = el(list, 'div', '', 'record');
        const text = el(row, 'div');
        el(text, 'b', item.title);
        el(text, 'p', new Date(item.time).toLocaleString());
        el(row, 'small', inventory(item.doc).length + ' items');
        button(row, 'Open copy', () => {
          modal.close();
          openCopy({ ...structuredClone(item.doc), name: item.title });
        });
        const remove = button(row, 'Remove', () => {
          if (remove.textContent !== 'Confirm') {
            remove.textContent = 'Confirm';
            return;
          }
          write(entries.filter((entry) => entry !== item));
        });
      }
    }
    refresh();
  }
  function pages() {
    begin(pageTitle + ' manager');
    const doc = getDoc();
    const active = doc.pages[getIndex()];
    function reorder(index, delta) {
      const target = index + delta;
      if (target < 0 || target >= doc.pages.length) return;
      modal.close();
      change(() => {
        const [item] = doc.pages.splice(index, 1);
        doc.pages.splice(target, 0, item);
        ctx.setIndex(doc.pages.indexOf(active));
      });
      pages();
    }
    for (const [i, page] of doc.pages.entries()) {
      const row = el(body, 'div', '', 'record');
      button(row, page.name, () => go(page), page === active);
      el(row, 'small', summary(page));
      button(row, 'Move up', () => reorder(i, -1)).disabled = i === 0;
      button(row, 'Move down', () => reorder(i, 1)).disabled =
        i === doc.pages.length - 1;
    }
  }
  const menu = document.createElement('select');
  menu.setAttribute('aria-label', 'Project tools');
  menu.add(new Option('Tools', ''));
  const commands = {
    Inventory: inventoryPanel,
    'Batch edit': layout,
    'Review layout': audit,
    Versions: versions,
    ['Manage ' + pageTitle.toLowerCase() + 's']: pages,
  };
  for (const name of Object.keys(commands))
    menu.add(new Option(name, name));
  menu.onchange = () => {
    const action = commands[menu.value];
    menu.selectedIndex = 0;
    action();
  };
  document.querySelector('nav .fill').before(menu);
}
