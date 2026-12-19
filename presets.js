import {
  app,
  catalog,
  place,
  size,
  pageTitle,
  draw,
  links,
} from './domain.js';
import { uid, validate, bounds, clamp, esc } from './model.js';
import { copySelection } from './organize.js';
const storeKey = app + '.templates.v1';
export function extract(page, ids, title) {
  const nodes = page.nodes.filter((n) => ids.has(n.id));
  if (!nodes.length) throw Error('Select at least one item');
  const edges = page.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const sheet = structuredClone({ ...page, nodes, edges, name: title });
  return validate({
    app,
    id: uid(),
    name: title,
    version: 1,
    pages: [sheet],
  });
}
export function preview(template) {
  const page = template.pages[0];
  const { x, y, w, h } = bounds(page.nodes, size);
  const shapes = page.nodes.map(
    (n) => `<g transform="translate(${n.x} ${n.y})">${draw(n, false)}</g>`,
  );
  return `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${esc(template.name)}">${links(page, null)}${shapes.join('')}</svg>`;
}
export function insert(template, target, point) {
  const source = template.pages[0];
  const box = bounds(source.nodes, size);
  let x = point.x,
    y = point.y;
  if (target.width) {
    const halfW = box.w / 2 - 45,
      halfH = box.h / 2 - 45;
    if (halfW * 2 > target.width || halfH * 2 > target.height)
      throw Error('This set is larger than the room');
    x = clamp(x, halfW, target.width - halfW);
    y = clamp(y, halfH, target.height - halfH);
  }
  const dx = x - (box.x + box.w / 2);
  const dy = y - (box.y + box.h / 2);
  const copies = copySelection(source, target, source.nodes);
  for (const n of copies) {
    n.x += dx;
    n.y += dy;
    place(n, target);
  }
  return copies;
}
export function setupPresets(ctx) {
  const { el, button, download, page, change, view, choose } = ctx;
  const modal = el(document.body, 'dialog', '', 'workspace');
  const bar = el(modal, 'div', '', 'row');
  el(bar, 'h2', 'Reusable sets');
  button(bar, 'Close', () => modal.close()).className = 'close';
  const actions = el(modal, 'div', '', 'actions');
  const content = el(modal, 'div');
  const message = el(modal, 'p', '', 'status');
  let templates = [];
  function save(next) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
      templates = next;
      browse();
    } catch {
      message.textContent =
        'Storage is full. Export and remove unused sets.';
    }
  }
  function reset() {
    content.replaceChildren();
    message.textContent = '';
  }
  function read() {
    try {
      templates = JSON.parse(localStorage.getItem(storeKey) || '[]');
      for (const template of templates) validate(template);
      browse();
    } catch {
      reset();
      message.textContent = 'Saved sets could not be read.';
    }
  }
  function create() {
    reset();
    const sheet = page();
    const ids = new Set();
    const name = el(content, 'input');
    name.placeholder = 'Set name';
    name.maxLength = 70;
    const controls = el(content, 'div', '', 'actions');
    const list = el(content, 'div', '', 'picklist');
    const panel = el(content, 'div', '', 'preview');
    const inputs = [];
    function refresh() {
      for (const [input, id] of inputs) input.checked = ids.has(id);
      panel.innerHTML = ids.size
        ? preview(extract(sheet, ids, name.value.trim() || 'Preview'))
        : '';
      message.textContent = ids.size + ' items selected';
    }
    button(controls, 'Select all', () => {
      for (const n of sheet.nodes) ids.add(n.id);
      refresh();
    });
    button(controls, 'Clear', () => {
      ids.clear();
      refresh();
    });
    for (const n of sheet.nodes) {
      const line = el(list, 'label');
      const box = el(line, 'input');
      box.type = 'checkbox';
      line.append(n.name);
      box.onchange = () => {
        if (box.checked) ids.add(n.id);
        else ids.delete(n.id);
        refresh();
      };
      inputs.push([box, n.id]);
    }
    button(
      content,
      'Save set',
      () => {
        try {
          const title = name.value.trim();
          if (!title) throw Error('Enter a name');
          const item = extract(sheet, ids, title);
          save([item, ...templates]);
        } catch (error) {
          message.textContent = error.message;
        }
      },
      true,
    );
    refresh();
  }
  function browse() {
    reset();
    if (!templates.length) {
      el(
        content,
        'p',
        'Keep a reusable selection from the current ' +
          pageTitle.toLowerCase() +
          '. Sets are stored in this browser and can be used across projects.',
      );
      return;
    }
    const search = el(content, 'input');
    search.placeholder = 'Filter by name or item type';
    const cards = el(content, 'div', '', 'cards');
    function refresh() {
      cards.replaceChildren();
      for (const item of templates) {
        const sheet = item.pages[0];
        const types = Array.from(
          new Set(sheet.nodes.map((n) => catalog[n.type].name)),
        );
        const labels = [item.name, ...types].join(' ').toLowerCase();
        if (!labels.includes(search.value.toLowerCase())) continue;
        const card = el(cards, 'div', '', 'card');
        el(card, 'b', item.name);
        const picture = el(card, 'div', '', 'preview');
        picture.innerHTML = preview(item);
        el(
          card,
          'small',
          sheet.nodes.length + ' items · ' + types.join(', '),
        );
        const row = el(card, 'div', '', 'actions');
        button(
          row,
          'Insert',
          () => {
            modal.close();
            change(() => {
              const copies = insert(item, page(), view());
              choose(copies[0].id);
            });
          },
          true,
        );
        button(row, 'Export', () =>
          download(
            JSON.stringify(item, null, 2),
            'json',
            'application/json',
          ),
        );
        const remove = button(row, 'Remove', () => {
          if (remove.textContent === 'Remove') {
            remove.textContent = 'Confirm';
            return;
          }
          save(templates.filter((t) => t.id !== item.id));
        });
      }
    }
    search.oninput = refresh;
    refresh();
  }
  button(actions, 'My sets', browse);
  button(actions, 'Create set', create);
  const file = el(actions, 'input');
  file.type = 'file';
  file.hidden = true;
  file.accept = '.json';
  button(actions, 'Import set', () => file.click());
  file.onchange = async () => {
    try {
      const selected = file.files[0];
      if (!selected) return;
      if (selected.size > 4000000) throw Error('Maximum file size is 4 MB');
      const item = validate(JSON.parse(await selected.text()));
      if (item.pages.length !== 1 || !item.pages[0].nodes.length)
        throw Error('Choose a single nonempty sheet');
      item.id = uid();
      save([item, ...templates]);
    } catch (error) {
      message.textContent = error.message;
    } finally {
      file.value = '';
    }
  };
  button(document.querySelector('footer'), 'Sets', () => {
    read();
    modal.showModal();
  });
}
