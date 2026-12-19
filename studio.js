import {
  app,
  accent,
  catalog,
  sample,
  blankPage,
  pageTitle,
  modeTitle,
  icon,
  draw,
  size,
  background,
  links,
  inspect,
  customMode,
  summary,
  help,
  place,
  removeNode,
  frame,
} from './domain.js';
import {
  uid,
  esc,
  clamp,
  createNode,
  History,
  validate,
  clonePage,
  bounds,
} from './model.js';
const $ = (id) => document.getElementById(id);
const stage = $('stage');
const key = app + '.studio.v1';
const dialog = document.querySelector('dialog');
let timer;
function toast(message) {
  const box = document.querySelector('output');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (box.hidden = true), 3000);
}
function ask(title, message, initial) {
  return new Promise((resolve) => {
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = message;
    const input = dialog.querySelector('input');
    input.hidden = initial === undefined;
    input.required = !input.hidden;
    input.value = initial ?? '';
    dialog.returnValue = '';
    dialog.onclose = () =>
      resolve(
        dialog.returnValue === 'ok'
          ? input.hidden
            ? true
            : input.value.trim()
          : null,
      );
    dialog.showModal();
    if (!input.hidden) {
      input.focus();
      input.select();
    }
  });
}
const fresh = (name) => ({
  app,
  version: 1,
  id: uid(),
  name,
  pages: [blankPage(pageTitle + ' 1')],
});
const demo = () => sample(fresh, createNode, uid);
let library,
  doc,
  index = 0,
  selected = null,
  history = new History(),
  snap = true,
  mode = false,
  drag = null,
  space = false;
let view = { x: 0, y: 0, z: 1 };
let storageError = false;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (stored?.docs?.length) {
    stored.docs.forEach(validate);
    library = stored.docs;
    doc = library.find((d) => d.id === stored.current) || library[0];
  }
} catch {
  storageError = true;
  toast('Saved projects could not be read. Export to keep edits.');
}
if (!doc) {
  doc = validate(demo());
  library = [doc];
}
const page = () => doc.pages[index];
const node = () => page().nodes.find((n) => n.id === selected);
const edge = () => page().edges.find((n) => n.id === selected);
function save() {
  try {
    validate(doc);
    library[library.findIndex((item) => item.id === doc.id)] = doc;
    if (storageError) throw Error();
    localStorage.setItem(
      key,
      JSON.stringify({ docs: library, current: doc.id }),
    );
    $('save').textContent = 'Saved locally';
  } catch {
    $('save').textContent = 'Unsaved · export';
    toast('Could not save. Export a JSON copy.');
  }
}
function state() {
  return { doc, index, selected };
}
function restore(s) {
  doc = s.doc;
  index = s.index;
  selected = s.selected;
}
function change(fn, refit = false) {
  const previous = structuredClone(state());
  try {
    fn();
    validate(doc);
  } catch (error) {
    restore(previous);
    toast(error.message);
    render();
    return;
  }
  history.push(previous);
  save();
  if (refit) fit();
  render();
}
function travel(back) {
  restore(history.move(state(), back));
  mode = false;
  save();
  fit();
  render();
}
function openProject(item) {
  doc = item;
  history = new History();
  index = 0;
  selected = null;
  mode = false;
  save();
  fit();
  render();
}
function addProject(item) {
  item.id = uid();
  library.push(item);
  openProject(item);
}
$('new').onclick = async () => {
  const name = await ask(
    'New project',
    'Start with an empty ' + pageTitle.toLowerCase(),
    'Untitled',
  );
  if (name) addProject(fresh(name));
};
$('projects').onchange = (e) =>
  openProject(library.find((x) => x.id === e.target.value));
$('copy').onclick = async () => {
  const name = await ask(
    'Fork project',
    'Create an independent copy.',
    doc.name.slice(0, 64) + ' copy',
  );
  if (name) addProject({ ...structuredClone(doc), name });
};
$('remove').onclick = async () => {
  if (
    !(await ask(
      'Delete project?',
      doc.name +
        ' will be removed from this browser. This cannot be undone.',
    ))
  )
    return;
  library = library.filter((x) => x.id !== doc.id);
  if (!library.length) library.push(demo());
  openProject(library[0]);
};
function download(text, extension, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download =
    (doc.name.replace(/[^a-z0-9_-]/gi, '_') || app) + '.' + extension;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('export').onclick = () =>
  download(JSON.stringify(doc, null, 2), 'json', 'application/json');
$('import').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 4000000) throw Error('Maximum file size is 4 MB');
    const item = validate(JSON.parse(await file.text()));
    addProject(item);
  } catch (error) {
    toast('Import failed: ' + error.message);
  } finally {
    e.target.value = '';
  }
};
function extent() {
  return frame(page()) || bounds(page().nodes, size);
}
$('image').onclick = () => {
  const { x, y, w, h } = extent();
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" font-family="system-ui" viewBox="' +
    [x, y, w, h].join(' ') +
    '"><rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="#0a1018"/>' +
    scene(false) +
    '</svg>';
  download(svg, 'svg', 'image/svg+xml');
};
function fit() {
  const { x, y, w, h } = extent();
  view = {
    x: x + w / 2,
    y: y + h / 2,
    z: clamp(
      Math.min(stage.clientWidth / (w + 30), stage.clientHeight / (h + 30)),
      0.05,
      1.5,
    ),
  };
  paint();
}
function world(e) {
  const r = stage.getBoundingClientRect();
  return {
    x: view.x + (e.clientX - r.left - r.width / 2) / view.z,
    y: view.y + (e.clientY - r.top - r.height / 2) / view.z,
  };
}
function scale(factor, e) {
  const before = e && world(e);
  view.z = clamp(view.z * factor, 0.05, 4);
  if (e) {
    const after = world(e);
    view.x += before.x - after.x;
    view.y += before.y - after.y;
  }
  paint();
}
const align = (v) => (snap ? Math.round(v / 10) * 10 : Math.round(v));
function position(n, x, y) {
  n.x = clamp(align(x), -99000, 99000);
  n.y = clamp(align(y), -99000, 99000);
  place(n, page());
}
function scene(live) {
  const p = page();
  return (
    background(p) +
    links(p, live ? selected : null) +
    p.nodes
      .map(
        (n) =>
          `<g data-node="${n.id}" transform="translate(${n.x} ${n.y})"><title>${esc(n.name)}</title>${draw(n, live && n.id === selected)}</g>`,
      )
      .join('')
  );
}
function paint() {
  const w = stage.clientWidth / view.z,
    h = stage.clientHeight / view.z;
  const x = view.x - w / 2,
    y = view.y - h / 2;
  stage.setAttribute('viewBox', [x, y, w, h].join(' '));
  stage.innerHTML =
    `<defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#293343"/></pattern></defs><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#dots)"/>` +
    scene(true);
  $('zoom').textContent = Math.round(view.z * 100) + '%';
}
function select(id) {
  selected = id;
  render();
}
function add(type, point = view) {
  if (!Object.hasOwn(catalog, type)) return;
  change(() => {
    const p = page();
    const n = createNode(
      type,
      point.x,
      point.y,
      catalog[type].name +
        ' ' +
        (p.nodes.filter((x) => x.type === type).length + 1),
    );
    position(n, n.x, n.y);
    for (
      let i = 0;
      i < 15 && p.nodes.some((x) => x.x === n.x && x.y === n.y);
      i++
    )
      position(n, n.x + 30, n.y + 30);
    p.nodes.push(n);
    selected = n.id;
    mode = false;
  });
}
function duplicate() {
  const n = node();
  if (!n) return;
  change(() => {
    const copy = {
      ...structuredClone(n),
      id: uid(),
      locked: false,
      name: n.name.slice(0, 64) + ' copy',
    };
    position(copy, n.x + 40, n.y + 40);
    page().nodes.push(copy);
    selected = copy.id;
  });
}
function erase() {
  if (!selected || node()?.locked) return;
  change(() => {
    removeNode(page(), selected);
    selected = null;
    mode = false;
  });
}
function button(parent, text, click, active = false) {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = click;
  b.classList.toggle('active', active);
  parent.append(b);
  return b;
}
function el(parent, tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}
function options(select, items, current) {
  select.replaceChildren();
  for (const [id, name] of items)
    select.add(new Option(name, id, false, id === current));
}
function field(parent, target, key, title, config = {}) {
  const label = el(parent, 'label', title);
  const input = el(
    label,
    config.choices ? 'select' : config.long ? 'textarea' : 'input',
  );
  if (config.choices)
    options(
      input,
      config.choices.map((x) => [x, x]),
      target[key],
    );
  else {
    if (typeof target[key] === 'number') {
      input.type = 'number';
      input.min = config.min ?? -99000;
      input.max = config.max ?? 99000;
    } else input.maxLength = config.long ? 500 : 70;
    input.value = target[key];
  }
  input.onchange = () => {
    let value = input.value.trim();
    if (input.type === 'number')
      value = clamp(
        Math.round(Number(value)),
        Number(input.min),
        Number(input.max),
      );
    if (value === '' && !config.long) {
      input.value = target[key];
      return;
    }
    change(() => {
      target[key] = value;
      config.after?.();
    });
  };
  return input;
}
function showInspector() {
  const root = $('details');
  root.replaceChildren();
  const p = page(),
    n = node(),
    e = edge();
  el(
    root,
    'h2',
    n ? catalog[n.type].name : e ? 'Connection' : pageTitle + ' settings',
  );
  if (n) {
    field(root, n, 'name', 'Label');
    const row = el(root, 'div', '', 'row');
    for (const k of ['x', 'y'])
      field(row, n, k, k.toUpperCase(), {
        after: () => place(n, p),
      }).disabled = n.locked;
  }
  if (!n && !e) {
    field(root, doc, 'name', 'Project');
    field(root, p, 'name', pageTitle + ' name');
  }
  inspect({ root, n, e, p, field, button, el, change, select, toast });
  if (n) {
    field(root, n, 'notes', 'Notes', { long: true });
    const actions = el(root, 'div', '', 'actions');
    button(actions, n.locked ? 'Unlock' : 'Lock position', () =>
      change(() => (n.locked = !n.locked)),
    );
    button(actions, 'Duplicate', duplicate);
    button(actions, 'Delete', erase).disabled = n.locked;
  }
  if (e) button(root, 'Delete connection', erase);
  if (selected) button(root, 'Done', () => select(null), true);
  const outline = $('outline');
  outline.replaceChildren();
  el(outline, 'h3', 'Contents · ' + p.nodes.length);
  for (const item of [...p.nodes].reverse()) {
    button(
      outline,
      (item.locked ? '◆ ' : '') + item.name,
      () => {
        view.x = item.x;
        view.y = item.y;
        select(item.id);
      },
      item.id === selected,
    );
  }
}
function showPages() {
  const intro = $('intro');
  intro.replaceChildren();
  const dropdown = el(intro, 'select');
  dropdown.setAttribute('aria-label', pageTitle);
  options(
    dropdown,
    doc.pages.map((p) => [p.id, p.name]),
    page().id,
  );
  dropdown.onchange = () => {
    index = dropdown.selectedIndex;
    mode = false;
    select(null);
    fit();
  };
  const actions = el(intro, 'div', '', 'actions');
  function append(p) {
    doc.pages.push(p);
    index = doc.pages.length - 1;
    selected = null;
    mode = false;
  }
  button(actions, '+ ' + pageTitle, () =>
    change(
      () => append(blankPage(pageTitle + ' ' + (doc.pages.length + 1))),
      true,
    ),
  );
  button(actions, 'Copy', () =>
    change(() => append(clonePage(page())), true),
  );
  button(actions, '−', async () => {
    if (await ask('Remove ' + pageTitle.toLowerCase() + '?', page().name))
      change(() => {
        doc.pages.splice(index, 1);
        index = Math.max(0, index - 1);
        selected = null;
        mode = false;
      }, true);
  }).disabled = doc.pages.length === 1;
  el(intro, 'h2', 'Library');
}
function showLibrary() {
  const root = $('library');
  root.replaceChildren();
  let group = '';
  for (const [type, item] of Object.entries(catalog)) {
    if (
      !(item.name + ' ' + item.group)
        .toLowerCase()
        .includes($('search').value.toLowerCase())
    )
      continue;
    if (group !== item.group) {
      group = item.group;
      el(root, 'h3', group);
    }
    const b = button(root, '', () => add(type));
    b.className = 'tile';
    b.innerHTML =
      '<svg viewBox="0 0 40 40">' + icon(type) + '</svg>' + esc(item.name);
    b.draggable = true;
    b.ondragstart = (e) => e.dataTransfer.setData('text/plain', type);
  }
  if (!root.children.length) el(root, 'p', 'No matches');
}
function render() {
  options(
    $('projects'),
    library.map((d) => [d.id, d.name]),
    doc.id,
  );
  $('undo').disabled = !history.past.length;
  $('redo').disabled = !history.future.length;
  $('grid').classList.toggle('active', snap);
  $('mode').classList.toggle('active', mode);
  $('mode').textContent = mode ? modeTitle[1] : modeTitle[0];
  $('count').textContent = summary(page());
  showPages();
  showInspector();
  paint();
}
stage.ondragover = (e) => e.preventDefault();
stage.ondrop = (e) => {
  e.preventDefault();
  add(e.dataTransfer.getData('text/plain'), world(e));
};
stage.onwheel = (e) => {
  e.preventDefault();
  scale(Math.exp(-e.deltaY * 0.0015), e);
};
stage.onpointerdown = (e) => {
  if (e.button > 1 || drag) return;
  const id = e.target.closest('[data-node]')?.dataset.node;
  const line = e.target.closest('[data-edge]')?.dataset.edge;
  const pan = space || e.button === 1;
  if (mode && !pan) {
    customMode({
      id,
      p: page(),
      n: node(),
      change,
      toast,
      select,
      uid,
      finish: (value) => {
        selected = value;
        mode = false;
      },
    });
    return;
  }
  if (!pan) select(id || line || null);
  const item = pan ? null : node();
  if (item?.locked || (line && !pan)) return;
  stage.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    item,
    x: e.clientX,
    y: e.clientY,
    ox: item?.x ?? view.x,
    oy: item?.y ?? view.y,
    previous: structuredClone(state()),
  };
};
stage.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const { item, x, y, ox, oy } = drag,
    dx = (e.clientX - x) / view.z,
    dy = (e.clientY - y) / view.z;
  if (item) position(item, ox + dx, oy + dy);
  else {
    view.x = ox - dx;
    view.y = oy - dy;
  }
  paint();
};
stage.onpointerup = stage.onpointercancel = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const { item, ox, oy, previous } = drag;
  drag = null;
  if (item && (item.x !== ox || item.y !== oy)) {
    history.push(previous);
    save();
    render();
  }
};
$('search').oninput = showLibrary;
$('grid').onclick = () => {
  snap = !snap;
  render();
};
$('mode').onclick = () => {
  mode = !mode;
  render();
};
$('fit').onclick = fit;
$('plus').onclick = () => scale(1.25);
$('minus').onclick = () => scale(0.8);
$('undo').onclick = () => travel(true);
$('redo').onclick = () => travel(false);
$('help').onclick = () =>
  ask(
    'Canvas shortcuts',
    'Drag library items onto the canvas or click to add.\nDrag empty space to pan. Scroll to zoom.\nSpace + drag to pan over objects.\nF fits the view. Esc clears selection.\nCtrl / Cmd + D duplicates. Delete removes.\nCtrl / Cmd + Z undoes. Shift + Z with the same modifier redoes.\n\n' +
      help,
  );
window.onkeydown = (e) => {
  if (
    document.querySelector('dialog[open]') ||
    /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
    drag
  )
    return;
  const k = e.key.toLowerCase(),
    mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z') travel(!e.shiftKey);
  else if (mod && k === 'd') duplicate();
  else if (mod) return;
  else if (k === 'delete' || k === 'backspace') erase();
  else if (k === 'escape') {
    mode = false;
    select(null);
  } else if (k === 'f') fit();
  else if (k === ' ' && e.target.tagName !== 'BUTTON') space = true;
  else return;
  e.preventDefault();
};
window.onkeyup = (e) => {
  if (e.key === ' ') space = false;
};
window.onblur = () => (space = false);
document.title = app;
document.querySelector('strong').textContent = app;
document.documentElement.style.setProperty('--accent', accent);
new ResizeObserver(paint).observe(stage);
showLibrary();
save();
render();
fit();
import { setupTools } from './organize.js';
setupTools({
  el,
  button,
  download,
  change,
  toast,
  getDoc: () => doc,
  getIndex: () => index,
  setIndex: (i) => (index = i),
  openCopy: addProject,
  show(i, id) {
    index = i;
    mode = false;
    selected = id;
    fit();
    if (node()) {
      view.x = node().x;
      view.y = node().y;
      view.z = Math.max(view.z, 0.85);
    }
    render();
  },
});
import { setupPresets } from './presets.js';
import { setupNavigation } from './navigate.js';
setupPresets({
  el,
  button,
  download,
  page,
  change,
  view: () => view,
  choose: (id) => {
    selected = id;
    mode = false;
  },
});
setupNavigation({
  el,
  button,
  stage,
  getView: () => view,
  page,
  paint,
  selected: () => selected,
});
