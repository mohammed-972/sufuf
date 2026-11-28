// Helpers shared by the dashboard (app.js) and the mosque directory (mosques.js)

const STATUS = [
  { max: 0.6, key: 'good', label: 'Available', icon: '✓' },
  { max: 0.85, key: 'warning', label: 'Busy', icon: '!' },
  { max: 1, key: 'serious', label: 'Nearly full', icon: '▲' },
  { max: Infinity, key: 'critical', label: 'Full', icon: '✕' },
];

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat();
const pct = (r) => `${Math.round(r * 100)}%`;
const ratio = (cur, cap) => (cap > 0 ? cur / cap : 0);

function statusFor(r) {
  if (r >= 1) return STATUS[3];
  return STATUS.find((s) => r < s.max);
}

function hall(m) {
  const capacity = m.sections.men.capacity + m.sections.women.capacity;
  const current = m.sections.men.current + m.sections.women.current;
  return { capacity, current, ratio: ratio(current, capacity) };
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

function pill(status) {
  return el('span', { class: 'pill' },
    el('span', { class: `icon status-${status.key}`, 'aria-hidden': 'true' }, status.icon),
    status.label);
}

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
  if (res.status === 204) return null;
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
}
