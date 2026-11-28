const SECTIONS = [
  { key: 'men', label: "Men's hall" },
  { key: 'women', label: "Women's hall" },
  { key: 'parking', label: 'Parking' },
];
const STEP = 10;
const REFRESH_MS = 3000;

const els = {
  kpis: $('kpis'), cards: $('cards'), table: $('table-view'), empty: $('empty'),
  mapView: $('map-view'), mapList: $('map-list'),
  search: $('search'), district: $('district-filter'), sort: $('sort'),
  sim: $('sim-toggle'), tooltip: $('tooltip'),
  dialog: $('add-dialog'), form: $('add-form'), formError: $('form-error'),
};

let state = { mosques: [], view: 'cards' };
try { state.view = localStorage.getItem('view') || 'cards'; } catch {}

// Deep link from the directory page: /?view=map&mosque=3
const params = new URLSearchParams(location.search);
if (['cards', 'table', 'map'].includes(params.get('view'))) state.view = params.get('view');
let pendingFocusId = Number(params.get('mosque')) || null;

function timeAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Date(iso).toLocaleString();
}

// ---------- Rendering ----------

function renderKpis(list) {
  const totals = list.reduce((acc, m) => {
    const h = hall(m);
    acc.capacity += h.capacity;
    acc.current += h.current;
    acc.parkCap += m.sections.parking.capacity;
    acc.parkCur += m.sections.parking.current;
    if (h.ratio >= 0.85) acc.nearFull += 1;
    return acc;
  }, { capacity: 0, current: 0, parkCap: 0, parkCur: 0, nearFull: 0 });

  const overall = ratio(totals.current, totals.capacity);
  const tiles = [
    ['Worshippers now', fmt.format(totals.current), `of ${fmt.format(totals.capacity)} prayer spaces`],
    ['Overall occupancy', pct(overall), statusFor(overall).label],
    ['Spaces available', fmt.format(totals.capacity - totals.current), `across ${list.length} mosques`],
    ['Parking available', fmt.format(totals.parkCap - totals.parkCur), `of ${fmt.format(totals.parkCap)} spots`],
    ['Nearly full or full', `${totals.nearFull}`, 'mosques at 85% or more'],
  ];
  els.kpis.replaceChildren(...tiles.map(([label, value, sub]) =>
    el('div', { class: 'kpi' },
      el('div', { class: 'kpi-label' }, label),
      el('div', { class: 'kpi-value' }, value),
      el('div', { class: 'kpi-sub' }, sub))));
}

function sectionRow(m, { key, label }) {
  const sec = m.sections[key];
  const r = ratio(sec.current, sec.capacity);
  const status = statusFor(r);
  const free = sec.capacity - sec.current;

  const meter = el('div', {
    class: 'meter', role: 'meter', 'aria-label': `${label} occupancy`,
    'aria-valuemin': 0, 'aria-valuemax': sec.capacity, 'aria-valuenow': sec.current,
    dataset: {
      tip: JSON.stringify({
        title: `${m.name} · ${label}`,
        lines: [`${fmt.format(sec.current)} / ${fmt.format(sec.capacity)} (${pct(r)})`,
          `${fmt.format(free)} ${key === 'parking' ? 'spots' : 'spaces'} free · ${status.label}`],
      }),
    },
  }, el('div', { class: `meter-fill status-${status.key}`, style: `width:${Math.min(100, r * 100)}%` }));

  const adjust = (delta) => async () => {
    try {
      const updated = await api(`/api/mosques/${m.id}/count`, {
        method: 'PATCH', body: JSON.stringify({ section: key, delta }),
      });
      state.mosques = state.mosques.map((x) => (x.id === updated.id ? updated : x));
      render();
    } catch (err) { alert(err.message); }
  };

  return el('div', { class: 'section-row' },
    el('div', { class: 'section-label' },
      el('span', {}, label),
      el('span', { class: 'num' }, sec.capacity ? `${fmt.format(sec.current)} / ${fmt.format(sec.capacity)}` : 'n/a')),
    el('div', { class: 'counter' },
      el('button', { 'aria-label': `Remove ${STEP} from ${label}`, title: `−${STEP}`, disabled: sec.current <= 0 ? '' : false, onclick: adjust(-STEP) }, '−'),
      el('button', { 'aria-label': `Add ${STEP} to ${label}`, title: `+${STEP}`, disabled: sec.current >= sec.capacity ? '' : false, onclick: adjust(STEP) }, '+')),
    meter);
}

function card(m) {
  const h = hall(m);
  const status = statusFor(h.ratio);
  return el('article', { class: 'card' },
    el('div', { class: 'card-head' },
      el('div', {},
        el('h3', { class: 'card-title' }, m.name),
        el('div', { class: 'card-district' }, m.district)),
      pill(status)),
    el('div', { class: 'hero' },
      el('span', { class: 'hero-value' }, pct(h.ratio)),
      el('span', { class: 'hero-label' }, `prayer hall full · ${fmt.format(h.capacity - h.current)} spaces free`)),
    ...SECTIONS.map((s) => sectionRow(m, s)),
    el('div', { class: 'card-foot' },
      el('span', {}, `Updated ${timeAgo(m.updatedAt)}`),
      el('span', {},
        el('button', { class: 'link-btn', onclick: () => resetMosque(m) }, 'Reset'),
        el('button', { class: 'link-btn danger', onclick: () => deleteMosque(m) }, 'Delete'))));
}

function table(list) {
  const head = el('tr', {},
    ...['Mosque', 'District', 'Status'].map((t) => el('th', {}, t)),
    ...["Men's hall", "Women's hall", 'Hall occupancy', 'Free spaces', 'Parking'].map((t) => el('th', { class: 'num' }, t)));
  const rows = list.map((m) => {
    const h = hall(m);
    const s = m.sections;
    const cell = (sec) => `${fmt.format(sec.current)} / ${fmt.format(sec.capacity)}`;
    return el('tr', {},
      el('td', {}, m.name), el('td', {}, m.district), el('td', {}, pill(statusFor(h.ratio))),
      el('td', { class: 'num' }, cell(s.men)), el('td', { class: 'num' }, cell(s.women)),
      el('td', { class: 'num' }, pct(h.ratio)),
      el('td', { class: 'num' }, fmt.format(h.capacity - h.current)),
      el('td', { class: 'num' }, cell(s.parking)));
  });
  return el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows));
}

function filtered() {
  const q = els.search.value.trim().toLowerCase();
  const d = els.district.value;
  const list = state.mosques.filter((m) =>
    (!d || m.district === d) &&
    (!q || m.name.toLowerCase().includes(q) || m.district.toLowerCase().includes(q)));

  const sorters = {
    'occupancy-desc': (a, b) => hall(b).ratio - hall(a).ratio,
    'occupancy-asc': (a, b) => hall(a).ratio - hall(b).ratio,
    name: (a, b) => a.name.localeCompare(b.name),
    'capacity-desc': (a, b) => hall(b).capacity - hall(a).capacity,
  };
  return list.sort(sorters[els.sort.value]);
}

function renderDistricts() {
  const current = els.district.value;
  const districts = [...new Set(state.mosques.map((m) => m.district))].sort();
  els.district.replaceChildren(
    el('option', { value: '' }, 'All districts'),
    ...districts.map((d) => el('option', { value: d }, d)));
  els.district.value = districts.includes(current) ? current : '';
}

// ---------- Map view ----------

const LONDON = [51.5074, -0.1278];
const mapState = { map: null, markers: new Map(), fitted: false, selectedId: null };

function ensureMap() {
  if (mapState.map || !window.L) return mapState.map;
  mapState.map = L.map('map', { zoomControl: true }).setView(LONDON, 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(mapState.map);
  return mapState.map;
}

function markerIcon(m) {
  const h = hall(m);
  const status = statusFor(h.ratio);
  const big = h.capacity >= 2000;
  const size = big ? 38 : 30;
  return L.divIcon({
    className: '',
    html: `<div class="mosque-marker status-${status.key}${big ? ' big' : ''}" title="${status.label}">${status.icon}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function popupContent(m) {
  const h = hall(m);
  const s = m.sections;
  const row = (label, value) =>
    el('div', { class: 'popup-row' }, el('span', {}, label), el('span', {}, value));
  const cell = (sec) => `${fmt.format(sec.current)} / ${fmt.format(sec.capacity)}`;
  return el('div', {},
    el('div', { class: 'popup-title' }, m.name),
    el('div', { class: 'popup-district' }, `${m.district} · London`),
    row('Hall occupancy', pct(h.ratio)),
    row('Free spaces', fmt.format(h.capacity - h.current)),
    row("Men's hall", cell(s.men)),
    row("Women's hall", cell(s.women)),
    row('Parking', cell(s.parking)),
    el('div', { class: 'popup-pill' }, pill(statusFor(h.ratio))));
}

function selectOnMap(m) {
  mapState.selectedId = m.id;
  const marker = mapState.markers.get(m.id);
  if (!marker) return;
  mapState.map.flyTo(marker.getLatLng(), Math.max(mapState.map.getZoom(), 14), { duration: 0.6 });
  marker.openPopup();
  renderMapList(filtered());
}

function renderMapList(list) {
  els.mapList.replaceChildren(...list.map((m) => {
    const h = hall(m);
    const status = statusFor(h.ratio);
    return el('li', {},
      el('button', { class: m.id === mapState.selectedId ? 'selected' : '', onclick: () => selectOnMap(m) },
        el('span', { class: 'ml-name' }, m.name),
        el('span', { class: 'ml-pct' }, pct(h.ratio)),
        el('span', { class: 'ml-meta' }, `${m.district} · ${status.label}`)));
  }));
}

function renderMap(list) {
  const map = ensureMap();
  if (!map) {
    els.mapList.replaceChildren(el('li', { class: 'ml-meta', style: 'padding:14px' },
      'Map library failed to load. Check your internet connection.'));
    return;
  }
  map.invalidateSize();

  const visible = new Set(list.map((m) => m.id));
  // Remove markers for mosques that are filtered out or deleted
  for (const [id, marker] of mapState.markers) {
    if (!visible.has(id)) { marker.remove(); mapState.markers.delete(id); }
  }
  // Add or update markers in place, so open popups survive the 3-second refresh
  for (const m of list) {
    if (!m.location) continue;
    let marker = mapState.markers.get(m.id);
    if (!marker) {
      marker = L.marker([m.location.lat, m.location.lng], { icon: markerIcon(m), riseOnHover: true })
        .bindPopup(popupContent(m))
        .on('click', () => { mapState.selectedId = m.id; renderMapList(filtered()); })
        .addTo(map);
      marker.iconKey = `${statusFor(hall(m).ratio).key}-${hall(m).capacity >= 2000}`;
      mapState.markers.set(m.id, marker);
    } else {
      marker.setLatLng([m.location.lat, m.location.lng]);
      const iconKey = `${statusFor(hall(m).ratio).key}-${hall(m).capacity >= 2000}`;
      if (marker.iconKey !== iconKey) marker.setIcon(markerIcon(m));
      marker.iconKey = iconKey;
      marker.setPopupContent(popupContent(m));
    }
  }

  if (!mapState.fitted && mapState.markers.size) {
    const bounds = L.latLngBounds([...mapState.markers.values()].map((mk) => mk.getLatLng()));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    mapState.fitted = true;
  }
  renderMapList(list);
}

function render() {
  const list = filtered();
  renderKpis(list);
  els.cards.hidden = state.view !== 'cards' || !list.length;
  els.table.hidden = state.view !== 'table' || !list.length;
  els.mapView.hidden = state.view !== 'map';
  els.empty.hidden = list.length > 0 || state.view === 'map';
  if (state.view === 'cards') els.cards.replaceChildren(...list.map(card));
  else if (state.view === 'table') els.table.replaceChildren(table(list));
  else renderMap(list);
  document.querySelectorAll('.segmented button').forEach((b) =>
    b.classList.toggle('active', b.dataset.view === state.view));
}

// ---------- Actions ----------

async function refresh() {
  try {
    const data = await api('/api/mosques');
    state.mosques = data.mosques;
    els.sim.checked = data.simulation;
    renderDistricts();
    render();
    if (pendingFocusId && state.view === 'map') {
      const target = state.mosques.find((m) => m.id === pendingFocusId);
      pendingFocusId = null;
      history.replaceState(null, '', location.pathname);
      if (target) selectOnMap(target);
    }
  } catch (err) {
    console.error(err);
  }
}

async function resetMosque(m) {
  if (!confirm(`Reset all counts for ${m.name} to 0?`)) return;
  await api(`/api/mosques/${m.id}/reset`, { method: 'POST' });
  refresh();
}

async function deleteMosque(m) {
  if (!confirm(`Delete ${m.name}? This cannot be undone.`)) return;
  await api(`/api/mosques/${m.id}`, { method: 'DELETE' });
  refresh();
}

// ---------- Events ----------

[els.search, els.district, els.sort].forEach((input) => input.addEventListener('input', render));

document.querySelectorAll('.segmented button').forEach((b) =>
  b.addEventListener('click', () => {
    state.view = b.dataset.view;
    try { localStorage.setItem('view', state.view); } catch {}
    render();
  }));

els.sim.addEventListener('change', async () => {
  await api('/api/simulation', { method: 'POST', body: JSON.stringify({ enabled: els.sim.checked }) });
});

$('add-btn').addEventListener('click', () => {
  els.form.reset();
  els.formError.hidden = true;
  els.dialog.showModal();
});
$('cancel-add').addEventListener('click', () => els.dialog.close());

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(els.form));
  try {
    await api('/api/mosques', { method: 'POST', body: JSON.stringify(body) });
    els.dialog.close();
    refresh();
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.hidden = false;
  }
});

// ---------- CSV import ----------

// RFC 4180-style parser: quoted fields, escaped quotes, CRLF, BOM.
// Detects ";" as the delimiter (common in European Excel exports) when it beats ",".
function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delim = (firstLine.split(';').length > firstLine.split(',').length) ? ';' : ',';

  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }

  const nonEmpty = rows.filter((r) => r.some((v) => v.trim() !== ''));
  if (nonEmpty.length < 2) return [];
  const headers = nonEmpty[0].map((h) => h.trim());
  return nonEmpty.slice(1).map((r) =>
    Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const imp = {
  dialog: $('import-dialog'), file: $('csv-file'), dropzone: $('dropzone'), dropText: $('dropzone-text'),
  summary: $('import-summary'), preview: $('import-preview'), error: $('import-error'),
  confirm: $('confirm-import'), rows: null,
};

const importMode = () => imp.dialog.querySelector('input[name="mode"]:checked').value;

function resetImport() {
  imp.rows = null;
  imp.file.value = '';
  imp.dropText.innerHTML = '<strong>Choose a CSV file</strong> or drag it here';
  imp.summary.hidden = imp.preview.hidden = imp.error.hidden = true;
  imp.confirm.disabled = true;
  imp.confirm.textContent = 'Import';
}

function showImportError(msg) {
  imp.error.textContent = msg;
  imp.error.hidden = false;
}

async function previewImport() {
  imp.error.hidden = true;
  imp.confirm.disabled = true;
  if (!imp.rows) return;
  try {
    const result = await api('/api/mosques/import', {
      method: 'POST', body: JSON.stringify({ rows: imp.rows, mode: importMode(), dryRun: true }),
    });
    renderImportPreview(result);
  } catch (err) {
    imp.summary.hidden = imp.preview.hidden = true;
    showImportError(err.message);
  }
}

function renderImportPreview(r) {
  const chips = [
    [`${r.added} to add`, 'good'],
    [`${r.updated} to update`, 'warning'],
    [`${r.skipped} with errors (skipped)`, 'critical'],
  ].filter(([text]) => !text.startsWith('0 '));
  imp.summary.replaceChildren(
    ...chips.map(([text, key]) => el('span', { class: 'pill' },
      el('span', { class: `icon status-${key}`, 'aria-hidden': 'true' }, key === 'good' ? '+' : key === 'warning' ? '↻' : '✕'),
      text)),
    r.mode === 'replace' && r.removed
      ? el('span', { class: 'warn-text' }, `Replace mode will remove the ${r.removed} current mosques.`)
      : null);
  imp.summary.hidden = false;

  const cell = (sec) => `${fmt.format(sec.current)} / ${fmt.format(sec.capacity)}`;
  const head = el('tr', {}, ...['Row', 'Mosque', 'District', 'Result'].map((t) => el('th', {}, t)),
    ...["Men's hall", "Women's hall", 'Parking'].map((t) => el('th', { class: 'num' }, t)));
  const rows = r.preview.map((p) => p.ok
    ? el('tr', {}, el('td', {}, p.row), el('td', {}, p.name), el('td', {}, p.district),
        el('td', {}, p.action === 'add' ? 'Add' : 'Update'),
        el('td', { class: 'num' }, cell(p.sections.men)), el('td', { class: 'num' }, cell(p.sections.women)),
        el('td', { class: 'num' }, cell(p.sections.parking)))
    : el('tr', {}, el('td', {}, p.row), el('td', {}, p.name), el('td', {}, p.district),
        el('td', { class: 'err', colspan: 4 }, `Skipped: ${p.error}`)));
  imp.preview.replaceChildren(el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows)));
  imp.preview.hidden = false;

  const total = r.added + r.updated;
  imp.confirm.disabled = total === 0;
  imp.confirm.textContent = total ? `Import ${total} mosque${total === 1 ? '' : 's'}` : 'Nothing to import';
}

async function loadCsvFile(file) {
  if (!file) return;
  resetImport();
  imp.dropText.innerHTML = '';
  imp.dropText.append(el('strong', {}, file.name), ` · ${(file.size / 1024).toFixed(1)} KB · choose another`);
  if (file.size > 2 * 1024 * 1024) return showImportError('File is too large (max 2 MB).');
  const rows = parseCsv(await file.text());
  if (!rows.length) return showImportError('The file needs a header row and at least one data row.');
  imp.rows = rows;
  previewImport();
}

$('import-btn').addEventListener('click', () => { resetImport(); imp.dialog.showModal(); });
$('cancel-import').addEventListener('click', () => imp.dialog.close());
imp.file.addEventListener('change', () => loadCsvFile(imp.file.files[0]));
imp.dialog.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', previewImport));

['dragenter', 'dragover'].forEach((ev) => imp.dropzone.addEventListener(ev, (e) => {
  e.preventDefault(); imp.dropzone.classList.add('drag');
}));
['dragleave', 'drop'].forEach((ev) => imp.dropzone.addEventListener(ev, (e) => {
  e.preventDefault(); imp.dropzone.classList.remove('drag');
}));
imp.dropzone.addEventListener('drop', (e) => loadCsvFile(e.dataTransfer.files[0]));

imp.confirm.addEventListener('click', async () => {
  const mode = importMode();
  if (mode === 'replace' && !confirm('Replace all current mosques with this file? This cannot be undone.')) return;
  imp.confirm.disabled = true;
  try {
    const r = await api('/api/mosques/import', {
      method: 'POST', body: JSON.stringify({ rows: imp.rows, mode, dryRun: false }),
    });
    imp.dialog.close();
    mapState.fitted = false; // re-frame the map around the new set
    await refresh();
    toast(`Imported: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}.`);
  } catch (err) {
    showImportError(err.message);
    imp.confirm.disabled = false;
  }
});

// Tooltip for meters (hover and keyboard-free; values are also shown as text)
document.addEventListener('pointermove', (e) => {
  const target = e.target.closest?.('.meter');
  if (!target) { els.tooltip.hidden = true; return; }
  const { title, lines } = JSON.parse(target.dataset.tip);
  els.tooltip.replaceChildren(el('strong', {}, title), ...lines.map((l) => el('div', {}, l)));
  els.tooltip.hidden = false;
  const { offsetWidth: w, offsetHeight: h } = els.tooltip;
  const x = Math.min(e.clientX + 12, window.innerWidth - w - 8);
  const y = e.clientY - h - 12 < 8 ? e.clientY + 16 : e.clientY - h - 12;
  els.tooltip.style.left = `${x}px`;
  els.tooltip.style.top = `${y}px`;
});

refresh();
setInterval(refresh, REFRESH_MS);
