import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, app, blankPage, size } from './domain.js';
import { validate, uid, createNode, clonePage, History } from './model.js';
import {
  inventory,
  csv,
  copySelection,
  filterRows,
  arrange,
  offset,
} from './organize.js';
import { extract, insert, preview } from './presets.js';
function fixture() {
  return sample(
    (name) => ({
      name,
      id: uid(),
      version: 1,
      app,
      pages: [blankPage('Demo')],
    }),
    createNode,
  );
}
test('example survives JSON round trip', () => {
  const doc = fixture();
  assert.deepEqual(validate(JSON.parse(JSON.stringify(doc))), doc);
});
test('duplicate pages have independent IDs and connections', () => {
  const doc = fixture();
  doc.pages.push(clonePage(doc.pages[0]));
  validate(doc);
});
test('invalid positions and duplicate IDs are rejected', () => {
  const doc = fixture(),
    nodes = doc.pages[0].nodes;
  nodes[0].x = Infinity;
  assert.throws(() => validate(doc));
  nodes[0].x = 100;
  nodes[0].id = nodes[1].id;
  assert.throws(() => validate(doc));
});
test('undo, redo and branching', () => {
  const h = new History();
  h.push({ a: 1 });
  const prev = h.move({ a: 2 }, true);
  assert.equal(prev.a, 1);
  assert.equal(h.move(prev, false).a, 2);
  h.move({ a: 2 }, true);
  h.push(prev);
  assert.equal(h.future.length, 0);
});
test('saved sets retain internal links and unique IDs', () => {
  const doc = fixture(),
    p = doc.pages[0];
  const t = extract(p, new Set(p.nodes.map((n) => n.id)), 'Sample');
  assert.ok(preview(t).includes('svg'));
  insert(t, p, { x: 450, y: 300 });
  assert.equal(p.nodes.length, t.pages[0].nodes.length * 2);
  assert.equal(p.edges.length, t.pages[0].edges.length * 2);
  validate(doc);
});
test('locked items resist bulk movement', () => {
  const doc = fixture(),
    p = doc.pages[0],
    n = p.nodes[0];
  n.locked = true;
  const x = n.x;
  offset(p.nodes, p, 30, 0);
  arrange(p.nodes, p, 'x', 'start');
  assert.equal(n.x, x);
  validate(doc);
});
test('inventory filters notes and quotes CSV cells', () => {
  const doc = fixture();
  doc.pages[0].nodes[0].notes = '=TEST("sample")';
  const rows = filterRows(inventory(doc), {
    query: 'test sample',
    sort: 'name',
  });
  assert.equal(rows.length, 1);
  assert.ok(csv(rows).includes("'=TEST"));
});
