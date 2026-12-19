import { catalog, app, defaults, validateExtra } from './domain.js';
export const uid = () => crypto.randomUUID();
export const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
export function createNode(type, x, y, name) {
  if (!Object.hasOwn(catalog, type)) throw Error('Unknown component');
  return {
    id: uid(),
    type,
    x,
    y,
    name: name || catalog[type].name,
    notes: '',
    locked: false,
    ...defaults(type),
  };
}
export function check(condition, message) {
  if (!condition) throw Error(message);
}
export function validText(value, max = 500) {
  return typeof value === 'string' && value.length <= max;
}
export function validNumber(value, min = -100000, max = 100000) {
  return Number.isFinite(value) && value >= min && value <= max;
}
export function validate(doc) {
  check(doc?.app === app && doc.version === 1, 'Wrong project format');
  check(validText(doc.name, 70) && doc.name.trim(), 'Missing project name');
  const ids = new Set();
  function register(item) {
    check(
      typeof item.id === 'string' &&
        /^[\w-]{1,80}$/.test(item.id) &&
        !ids.has(item.id),
      'Invalid or repeated ID',
    );
    ids.add(item.id);
  }
  register(doc);
  check(
    Array.isArray(doc.pages) && doc.pages.length > 0,
    'Project needs a sheet',
  );
  for (const page of doc.pages) {
    register(page);
    check(
      validText(page.name, 70) &&
        Array.isArray(page.nodes) &&
        Array.isArray(page.edges),
      'Invalid sheet',
    );
    for (const n of page.nodes) {
      register(n);
      check(
        typeof n.type === 'string' && Object.hasOwn(catalog, n.type),
        'Unknown type',
      );
      check(validNumber(n.x) && validNumber(n.y), 'Invalid position');
      check(
        validText(n.name, 70) &&
          validText(n.notes) &&
          typeof n.locked === 'boolean',
        'Invalid properties',
      );
    }
    for (const e of page.edges) register(e);
    validateExtra(page, { check, validText, validNumber });
  }
  return doc;
}
export function clonePage(page) {
  const copy = structuredClone(page);
  copy.id = uid();
  copy.name = page.name.slice(0, 64) + ' copy';
  const mapping = new Map();
  for (const n of copy.nodes) {
    const id = uid();
    mapping.set(n.id, id);
    n.id = id;
  }
  for (const e of copy.edges) {
    e.id = uid();
    e.from = mapping.get(e.from);
    e.to = mapping.get(e.to);
  }
  return copy;
}
export class History {
  past = [];
  future = [];
  push(state) {
    this.past.push(structuredClone(state));
    if (this.past.length > 80) this.past.shift();
    this.future = [];
  }
  move(current, back) {
    const source = back ? this.past : this.future;
    if (!source.length) return current;
    const dest = back ? this.future : this.past;
    dest.push(structuredClone(current));
    return source.pop();
  }
}
export function bounds(nodes, size) {
  if (!nodes.length) return { x: -400, y: -250, w: 800, h: 500 };
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const n of nodes) {
    const [w, h] = size(n);
    left = Math.min(left, n.x - w / 2);
    right = Math.max(right, n.x + w / 2);
    top = Math.min(top, n.y - h / 2);
    bottom = Math.max(bottom, n.y + h / 2);
  }
  return {
    x: left - 45,
    y: top - 45,
    w: right - left + 90,
    h: bottom - top + 90,
  };
}
