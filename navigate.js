import { size, frame, app, catalog } from './domain.js';
import { bounds, clamp, esc } from './model.js';
export function region(page, view, width, height) {
  const box = bounds(page.nodes, size);
  const outer = frame(page) || box;
  const viewport = {
    x: view.x - width / (2 * view.z),
    y: view.y - height / (2 * view.z),
    w: width / view.z,
    h: height / view.z,
  };
  const left = Math.min(outer.x, viewport.x);
  const top = Math.min(outer.y, viewport.y);
  const right = Math.max(outer.x + outer.w, viewport.x + viewport.w);
  const bottom = Math.max(outer.y + outer.h, viewport.y + viewport.h);
  const scale = Math.max((right - left) / 200, (bottom - top) / 120);
  return {
    x: (left + right) / 2 - scale * 100,
    y: (top + bottom) / 2 - scale * 60,
    w: scale * 200,
    h: scale * 120,
    viewport,
    outer,
  };
}
function rectangle(box, fill, stroke) {
  return `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="${fill}" stroke="${stroke}" vector-effect="non-scaling-stroke"/>`;
}
export function setupNavigation(ctx) {
  const { el, button, stage, getView, page, paint, selected } = ctx;
  const wrapper = el(stage.parentElement, 'div', '', 'overview');
  const map = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wrapper.append(map);
  map.setAttribute('aria-label', 'Click to center view');
  const key = app + '.overview';
  let visible = false;
  try {
    visible = localStorage.getItem(key) === 'on';
  } catch {}
  const toggle = button(
    document.querySelector('footer'),
    'Overview',
    () => {
      visible = !visible;
      try {
        localStorage.setItem(key, visible ? 'on' : 'off');
      } catch {}
      refresh();
    },
  );
  let last;
  function refresh() {
    toggle.classList.toggle('active', visible);
    wrapper.hidden = !visible;
    if (!visible || !stage.clientWidth) return;
    const p = page(),
      view = getView();
    last = region(p, view, stage.clientWidth, stage.clientHeight);
    map.setAttribute('viewBox', [last.x, last.y, last.w, last.h].join(' '));
    const ids = new Map(p.nodes.map((n) => [n.id, n]));
    const connections = p.edges.map((e) => {
      const a = ids.get(e.from),
        b = ids.get(e.to);
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#65798d" vector-effect="non-scaling-stroke"/>`;
    });
    const shapes = p.nodes.map((n) => {
      const [w, h] = size(n);
      const box = { x: n.x - w / 2, y: n.y - h / 2, w, h };
      const fill =
        n.id === selected() ? '#fff' : catalog[n.type].color || '#d69969';
      return rectangle(box, fill, '#151d26');
    });
    map.innerHTML =
      rectangle(last.outer, '#18232f', '#435165') +
      connections.join('') +
      shapes.join('') +
      rectangle(last.viewport, '#ffffff0c', '#fff');
  }
  let drag;
  function center(event) {
    const rect = map.getBoundingClientRect();
    const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    const view = getView();
    view.x = drag.x + x * drag.w;
    view.y = drag.y + y * drag.h;
    paint();
  }
  map.onpointerdown = (e) => {
    if (!last) return;
    drag = last;
    map.setPointerCapture(e.pointerId);
    center(e);
  };
  map.onpointermove = (e) => {
    if (drag) center(e);
  };
  map.onpointerup = map.onpointercancel = () => {
    drag = null;
  };
  new MutationObserver(refresh).observe(stage, {
    attributes: true,
    attributeFilter: ['viewBox'],
  });
  refresh();
}
