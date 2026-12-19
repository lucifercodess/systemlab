import { esc, uid } from './model.js';
export const app = 'SystemLab',
  accent = '#76e5c1',
  pageTitle = 'Map',
  modeTitle = ['Connect', 'Pick endpoints'];
export const help =
  'Select a source, click Connect, then click a destination. Click an arrow to edit its protocol. Capacity values document the design.';
const items = [
  [
    'client',
    'Client',
    'Entry points',
    '#86baff',
    'M5 7H35V28H5ZM20 28V34M12 34H28',
    'Users',
    1000,
  ],
  [
    'gateway',
    'API gateway',
    'Entry points',
    '#86baff',
    'M5 34V7H35V34M12 34V14H28V34M2 34H38',
    'Requests / sec',
    2000,
  ],
  [
    'balance',
    'Load balancer',
    'Entry points',
    '#86baff',
    'M20 5V16M5 31V16H35V31M20 16V31M1 27L5 32L9 27M16 27L20 32L24 27M31 27L35 32L39 27',
    'Connections',
    5000,
  ],
  [
    'server',
    'Server',
    'Compute',
    accent,
    'M5 6H35V17H5ZM5 23H35V34H5ZM10 11H15M10 28H15',
    'Requests / sec',
    500,
  ],
  [
    'worker',
    'Worker',
    'Compute',
    accent,
    'M12 5L3 20L12 35M28 5L37 20L28 35M23 7L17 33',
    'Jobs / sec',
    100,
  ],
  [
    'function',
    'Function',
    'Compute',
    accent,
    'M7 5H15L29 35H36M18 14L6 35',
    'Concurrency',
    50,
  ],
  [
    'db',
    'Database',
    'Storage',
    '#c09bff',
    'M5 10C5 1 35 1 35 10S5 19 5 10V30C5 39 35 39 35 30V10M5 20C5 29 35 29 35 20',
    'Storage GB',
    250,
  ],
  [
    'cache',
    'Cache',
    'Storage',
    '#c09bff',
    'M22 3L6 24H18L16 37L34 15H22Z',
    'Memory MB',
    1024,
  ],
  [
    'store',
    'Object store',
    'Storage',
    '#c09bff',
    'M4 11L20 3L36 11V29L20 37L4 29ZM4 11L20 19L36 11M20 19V37',
    'Storage GB',
    1000,
  ],
  [
    'queue',
    'Message queue',
    'Messaging',
    '#ffbb75',
    'M3 6H37M3 34H37M5 14H11V26H5ZM17 14H23V26H17ZM29 14H35V26H29Z',
    'Max messages',
    10000,
  ],
  [
    'broker',
    'Broker',
    'Messaging',
    '#ffbb75',
    'M5 20H19L32 7M19 20L32 33M19 20H35M2 17H8V23H2ZM29 4H35V10H29ZM29 30H35V36H29Z',
    'Messages / sec',
    1500,
  ],
];
export const catalog = Object.fromEntries(
  items.map(([id, name, group, color, path, unit, value]) => [
    id,
    { name, group, color, path, unit, value },
  ]),
);
const protocols = [
  'HTTPS',
  'HTTP',
  'TCP',
  'gRPC',
  'AMQP',
  'SQL',
  'Redis',
  'Kafka',
];
const zones = ['Public', 'Private', 'Data', 'External'];
export function defaults(type) {
  const { group, value } = catalog[type];
  return {
    capacity: value,
    zone:
      group === 'Storage'
        ? 'Data'
        : group === 'Entry points'
          ? 'Public'
          : 'Private',
    replicas: 1,
  };
}
export const blankPage = (name) => ({
  id: uid(),
  name,
  nodes: [],
  edges: [],
});
export function sample(fresh, create) {
  const project = fresh('Checkout platform'),
    p = project.pages[0];
  p.name = 'Production';
  const add = (type, x, y, name) => p.nodes.push(create(type, x, y, name));
  add('client', 0, 150, 'Storefront');
  add('balance', 230, 150, 'Ingress');
  add('server', 460, 20, 'Catalog API');
  add('server', 460, 280, 'Orders API');
  add('cache', 700, -70, 'Product cache');
  add('db', 700, 120, 'Primary SQL');
  add('queue', 700, 320, 'Order events');
  add('worker', 940, 320, 'Fulfilment');
  for (const [a, b, protocol] of [
    [0, 1, 'HTTPS'],
    [1, 2, 'HTTP'],
    [1, 3, 'HTTP'],
    [2, 4, 'Redis'],
    [2, 5, 'SQL'],
    [3, 5, 'SQL'],
    [3, 6, 'AMQP'],
    [6, 7, 'AMQP'],
  ]) {
    p.edges.push({
      id: uid(),
      from: p.nodes[a].id,
      to: p.nodes[b].id,
      protocol,
      notes: '',
    });
  }
  return project;
}
export function validateExtra(p, { check, validText, validNumber }) {
  const ids = new Set(p.nodes.map((n) => n.id)),
    seen = new Set();
  for (const n of p.nodes) {
    check(zones.includes(n.zone), 'Invalid zone');
    check(
      validNumber(n.capacity, 1, 1000000000) &&
        Number.isInteger(n.capacity),
      'Invalid capacity',
    );
    check(
      validNumber(n.replicas, 1, 999) && Number.isInteger(n.replicas),
      'Invalid replica count',
    );
  }
  for (const e of p.edges) {
    check(
      ids.has(e.from) && ids.has(e.to) && e.from !== e.to,
      'Missing endpoint',
    );
    check(
      protocols.includes(e.protocol) && validText(e.notes),
      'Invalid protocol or notes',
    );
    const pair = [e.from, e.to].sort().join('/');
    check(!seen.has(pair), 'These components are already linked');
    seen.add(pair);
  }
}
export const size = () => [184, 86];
export const frame = () => null;
export const background = () => '';
export function place(n) {
  n.x = Math.round(n.x);
  n.y = Math.round(n.y);
}
export function icon(type) {
  const { color, path } = catalog[type];
  return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
}
export function draw(n, active) {
  const { color } = catalog[n.type];
  const label = n.name.length > 16 ? n.name.slice(0, 15) + '…' : n.name;
  return `<rect x="-92" y="-43" width="184" height="86" rx="13" fill="#161f2c" stroke="${active ? accent : '#47546a'}" stroke-width="${active ? 3 : 1.5}"/>
<g transform="translate(-80 -27) scale(.76)">${icon(n.type)}</g>
<text x="-41" y="-8" font-weight="600" font-size="13" fill="#f4f8fe">${esc(label)}</text>
<text x="-76" y="25" fill="${color}" font-size="11">${catalog[n.type].name} · ×${n.replicas}</text>
<text x="78" y="25" text-anchor="end" fill="#a1b0c1" font-size="11">${n.zone}</text>`;
}
export function links(p, selected) {
  const lookup = new Map(p.nodes.map((n) => [n.id, n]));
  return p.edges
    .map((e) => {
      const a = lookup.get(e.from),
        b = lookup.get(e.to);
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const t = 1 / Math.max(Math.abs(dx) / 94, Math.abs(dy) / 45, 0.001);
      const x = a.x + dx * t,
        y = a.y + dy * t,
        u = b.x - dx * t,
        v = b.y - dy * t;
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const color = selected === e.id ? accent : '#8ba1c0';
      return `<g data-edge="${e.id}"><path d="M${x} ${y}L${u} ${v}" stroke="transparent" stroke-width="20"/><path d="M${x} ${y}L${u} ${v}" stroke="${color}" stroke-width="2"/><path transform="translate(${u} ${v}) rotate(${angle})" fill="${color}" d="M0 0L-12 -6V6Z"/><g transform="translate(${(x + u) / 2} ${(y + v) / 2})"><rect x="-19" width="38" y="-9" height="18" rx="5" fill="#0d1520"/><text y="4" font-size="10" text-anchor="middle" fill="${color}">${e.protocol}</text></g></g>`;
    })
    .join('');
}
export function removeNode(p, id) {
  p.nodes = p.nodes.filter((x) => x.id !== id);
  p.edges = p.edges.filter((e) => ![e.id, e.from, e.to].includes(id));
}
export function customMode({
  id,
  n,
  p,
  change,
  toast,
  select,
  uid,
  finish,
}) {
  if (!id) return toast('Choose a component');
  if (!n) return select(id);
  if (id === n.id) return toast('Choose a different component');
  change(() => {
    const e = {
      id: uid(),
      from: n.id,
      to: id,
      protocol: 'HTTPS',
      notes: '',
    };
    p.edges.push(e);
    finish(e.id);
  });
}
export function summary(p) {
  return (
    p.nodes.length + ' components · ' + p.edges.length + ' connections'
  );
}
export function inspect({
  n,
  e,
  p,
  field,
  el,
  button,
  root,
  change,
  select,
}) {
  const name = (id) => p.nodes.find((n) => n.id === id).name;
  if (e) {
    el(root, 'p', name(e.from) + ' → ' + name(e.to));
    field(root, e, 'protocol', 'Protocol', { choices: protocols });
    field(root, e, 'notes', 'Purpose', { long: true });
    button(root, 'Reverse direction', () =>
      change(() => {
        [e.from, e.to] = [e.to, e.from];
      }),
    );
    return;
  }
  if (n) {
    field(root, n, 'zone', 'Network zone', { choices: zones });
    field(root, n, 'replicas', 'Instances', { min: 1, max: 999 });
    field(root, n, 'capacity', catalog[n.type].unit + ' per instance', {
      min: 1,
      max: 1000000000,
    });
    el(root, 'h3', 'Connections');
    for (const link of p.edges.filter(
      (l) => l.from === n.id || l.to === n.id,
    )) {
      const target =
        link.from === n.id ? '→ ' + name(link.to) : '← ' + name(link.from);
      button(
        el(root, 'div', '', 'actions'),
        link.protocol + ' ' + target,
        () => select(link.id),
      );
    }
    return;
  }
  el(
    root,
    'p',
    'Drag a component onto the map. Select it and choose Connect to draw an arrow.',
  );
  el(root, 'h3', 'Instance inventory');
  for (const zone of zones) {
    const count = p.nodes
      .filter((n) => n.zone === zone)
      .reduce((a, n) => a + n.replicas, 0);
    el(root, 'p', zone + ' · ' + count);
  }
  const isolated = p.nodes.filter(
    (n) => !p.edges.some((e) => e.from === n.id || e.to === n.id),
  );
  if (isolated.length) {
    el(root, 'h3', 'Unconnected');
    for (const item of isolated)
      button(root, item.name, () => select(item.id));
  }
}
