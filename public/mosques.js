const TZ = 'Europe/London';
const PRAYER_ROWS = [
  { key: 'fajr', label: 'Fajr' },
  { key: 'sunrise', label: 'Sunrise', noIqamah: true },
  { key: 'dhuhr', label: 'Dhuhr' },
  { key: 'asr', label: 'Asr' },
  { key: 'maghrib', label: 'Maghrib' },
  { key: 'isha', label: 'Isha' },
];
const PRAYERS = PRAYER_ROWS.filter((p) => !p.noIqamah).map((p) => p.key);

const els = {
  cards: $('dir-cards'), empty: $('empty'), search: $('search'), district: $('district-filter'),
  date: $('date'), method: $('method'), asr: $('asr'), highLat: $('highlat'),
  dayDate: $('day-date'), dayHijri: $('day-hijri'), clock: $('clock'),
  dialog: $('edit-dialog'), form: $('edit-form'), formError: $('edit-error'), editTitle: $('edit-title'),
};

const state = { mosques: [], editing: null };

// ---------- Settings (remembered per browser) ----------

const settings = { method: 'MWL', asr: 'standard', highLat: 'angle' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('prayerSettings') || '{}')); } catch {}
const saveSettings = () => { try { localStorage.setItem('prayerSettings', JSON.stringify(settings)); } catch {} };

els.method.replaceChildren(...Object.entries(PrayTimes.METHODS).map(([k, v]) => el('option', { value: k }, v.label)));
els.highLat.replaceChildren(...Object.entries(PrayTimes.HIGH_LAT_RULES).map(([k, v]) => el('option', { value: k }, v)));
els.method.value = settings.method;
els.asr.value = settings.asr;
els.highLat.value = settings.highLat;

// ---------- Date & time helpers (always in London time) ----------

const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

function londonToday() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function parseISODate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

function addDays(iso, n) {
  const { y, m, d } = parseISODate(iso);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Round to the nearest minute, as published timetables do
const roundMinute = (date) => new Date(Math.round(date.getTime() / 60000) * 60000);
const addMinutes = (date, n) => new Date(date.getTime() + n * 60000);
const fmtTime = (date) => (date ? timeFmt.format(date) : '—');

function fmtDuration(ms) {
  const mins = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`;
}

function timesFor(mosque, iso) {
  const raw = PrayTimes.compute(parseISODate(iso), mosque.location.lat, mosque.location.lng, settings);
  return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v && roundMinute(v)]));
}

// Next adhan from now (looks into tomorrow after Isha)
function nextPrayer(mosque) {
  const now = Date.now();
  const today = londonToday();
  for (const iso of [today, addDays(today, 1)]) {
    const t = timesFor(mosque, iso);
    for (const p of PRAYERS) {
      if (t[p] && t[p].getTime() > now) return { key: p, time: t[p], iso };
    }
  }
  return null;
}

// Jumu'ah times are local wall-clock "HH:MM"; it's Friday if the chosen date is a Friday
const isFriday = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 5;

// ---------- Rendering ----------

function renderBanner() {
  const iso = els.date.value;
  const date = new Date(`${iso}T12:00:00Z`);
  els.dayDate.textContent = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
    + (iso === londonToday() ? ' · Today' : '');
  try {
    els.dayHijri.textContent = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  } catch { els.dayHijri.textContent = ''; }
}

function locationBlock(m) {
  const { lat, lng } = m.location;
  const osm = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
  const directions = `https://www.openstreetmap.org/directions?route=%3B${lat}%2C${lng}`;
  return el('div', { class: 'dir-location' },
    el('span', { class: 'pin', 'aria-hidden': 'true' }),
    el('div', {},
      el('div', { class: 'dir-address' }, m.address || 'Address not set'),
      el('div', { class: 'dir-coords' }, `${m.district} · ${lat.toFixed(4)}, ${lng.toFixed(4)}`),
      el('div', { class: 'dir-links' },
        el('a', { href: `/?view=map&mosque=${m.id}` }, 'View on map'),
        el('a', { href: directions, target: '_blank', rel: 'noopener' }, 'Directions ↗'),
        el('a', { href: osm, target: '_blank', rel: 'noopener' }, 'OpenStreetMap ↗'))));
}

function dirCard(m) {
  const iso = els.date.value;
  const isToday = iso === londonToday();
  const times = timesFor(m, iso);
  const next = isToday ? nextPrayer(m) : null;
  const nextKey = next && next.iso === iso ? next.key : null;
  const h = hall(m);

  const rows = PRAYER_ROWS.map((p) => {
    const adhan = times[p.key];
    const iqamah = !p.noIqamah && adhan ? addMinutes(adhan, m.iqamah?.[p.key] ?? 0) : null;
    const passed = isToday && adhan && adhan.getTime() < Date.now() && p.key !== nextKey;
    return el('tr', { class: [p.key === nextKey ? 'next' : '', passed ? 'passed' : '', p.noIqamah ? 'muted-row' : ''].join(' ').trim() },
      el('td', {}, p.label, p.key === nextKey ? el('span', { class: 'next-tag' }, 'Next') : null),
      el('td', { class: 'num' }, fmtTime(adhan)),
      el('td', { class: 'num' }, p.noIqamah ? '' : fmtTime(iqamah)));
  });

  const friday = isFriday(iso);
  const jumuah = (m.jumuah || []).length ? m.jumuah.join(' · ') : 'Not set';

  // The "Next" countdown spans midnight: after Isha it points at tomorrow's Fajr
  const nextBanner = next
    ? el('div', { class: 'next-banner', dataset: { at: next.time.getTime() } },
        el('span', {}, 'Next: ', el('strong', {}, `${PRAYER_ROWS.find((p) => p.key === next.key).label} ${fmtTime(next.time)}`),
          next.iso !== iso ? ' (tomorrow)' : ''),
        el('span', { class: 'countdown' }, `in ${fmtDuration(next.time - Date.now())}`))
    : null;

  return el('article', { class: 'card dir-card' },
    el('div', { class: 'card-head' },
      el('div', {},
        el('h3', { class: 'card-title' }, m.name),
        el('div', { class: 'card-district' }, m.district)),
      el('span', { title: `Live: ${pct(h.ratio)} of prayer hall in use` }, pill(statusFor(h.ratio)))),
    locationBlock(m),
    nextBanner,
    el('table', { class: 'prayer-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Prayer'), el('th', { class: 'num' }, 'Adhan'), el('th', { class: 'num' }, 'Iqamah'))),
      el('tbody', {}, ...rows)),
    el('div', { class: `jumuah${friday ? ' today' : ''}` },
      el('span', {}, "Jumu'ah", friday ? el('span', { class: 'next-tag' }, 'Friday') : null),
      el('strong', {}, jumuah)),
    el('div', { class: 'card-foot' },
      el('span', {}, `${fmt.format(h.capacity)} prayer spaces · ${fmt.format(m.sections.parking.capacity)} parking`),
      el('button', { class: 'link-btn', onclick: () => openEdit(m) }, 'Edit timetable')));
}

function filtered() {
  const q = els.search.value.trim().toLowerCase();
  const d = els.district.value;
  return state.mosques
    .filter((m) => m.location)
    .filter((m) => (!d || m.district === d) &&
      (!q || [m.name, m.district, m.address || ''].some((s) => s.toLowerCase().includes(q))))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function render() {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(els.date.value)) els.date.value = londonToday();
  renderBanner();
  const list = filtered();
  els.empty.hidden = list.length > 0;
  els.cards.replaceChildren(...list.map(dirCard));
}

function renderDistricts() {
  const current = els.district.value;
  const districts = [...new Set(state.mosques.map((m) => m.district))].sort();
  els.district.replaceChildren(el('option', { value: '' }, 'All districts'),
    ...districts.map((d) => el('option', { value: d }, d)));
  els.district.value = districts.includes(current) ? current : '';
}

// Cheap per-second tick: clock + countdowns; full re-render when a prayer time passes
let lastMinute = null;
function tick() {
  els.clock.textContent = clockFmt.format(new Date());
  let needsRender = false;
  document.querySelectorAll('.next-banner').forEach((b) => {
    const ms = Number(b.dataset.at) - Date.now();
    if (ms <= 0) needsRender = true;
    else b.querySelector('.countdown').textContent = `in ${fmtDuration(ms)}`;
  });
  const minute = Math.floor(Date.now() / 60000);
  if (needsRender || (lastMinute !== null && minute !== lastMinute && !els.dialog.open)) render();
  lastMinute = minute;
}

async function load() {
  try {
    const data = await api('/api/mosques');
    state.mosques = data.mosques;
    renderDistricts();
    render();
  } catch (err) {
    els.cards.replaceChildren(el('p', { class: 'empty' }, `Could not load mosques: ${err.message}`));
  }
}

// ---------- Editing ----------

function openEdit(m) {
  state.editing = m;
  els.editTitle.textContent = `Edit timetable · ${m.name}`;
  const f = els.form.elements;
  f.address.value = m.address || '';
  for (const p of PRAYERS) f[p].value = m.iqamah?.[p] ?? 0;
  f.jumuah.value = (m.jumuah || []).join(', ');
  els.formError.hidden = true;
  els.dialog.showModal();
}

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = els.form.elements;
  const body = {
    address: f.address.value,
    iqamah: Object.fromEntries(PRAYERS.map((p) => [p, Number(f[p].value)])),
    jumuah: f.jumuah.value,
  };
  try {
    const updated = await api(`/api/mosques/${state.editing.id}/details`, { method: 'PATCH', body: JSON.stringify(body) });
    state.mosques = state.mosques.map((m) => (m.id === updated.id ? updated : m));
    els.dialog.close();
    render();
    toast(`Saved timetable for ${updated.name}.`);
  } catch (err) {
    els.formError.textContent = err.message;
    els.formError.hidden = false;
  }
});
$('cancel-edit').addEventListener('click', () => els.dialog.close());

// ---------- Events ----------

els.date.value = londonToday();
[els.search, els.district, els.date].forEach((i) => i.addEventListener('input', render));
$('today-btn').addEventListener('click', () => { els.date.value = londonToday(); render(); });
[[els.method, 'method'], [els.asr, 'asr'], [els.highLat, 'highLat']].forEach(([input, key]) =>
  input.addEventListener('change', () => { settings[key] = input.value; saveSettings(); render(); }));

load();
tick();
setInterval(tick, 1000);
setInterval(load, 30000); // pick up edits, imports and live occupancy changes
