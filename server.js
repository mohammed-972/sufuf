import express from 'express';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.resolve('data');
const DATA_FILE = path.join(DATA_DIR, 'mosques.json');
const SECTIONS = ['men', 'women', 'parking'];

app.use(express.json({ limit: '2mb' }));
app.use(express.static('public', { extensions: ['html'] })); // /mosques -> mosques.html

// ---------- Data store (JSON file, so data survives restarts) ----------

// Fictional locations scattered around London, UK
const SAMPLE_LOCATIONS = [
  [51.5642, -0.1065],
  [51.5194, -0.0610],
  [51.4994, -0.1050],
  [51.5155, -0.1410],
  [51.5390, -0.0050],
  [51.4875, -0.1700],
];

// Random point within a central-London box, for mosques added without coordinates
function randomLondonLocation() {
  return {
    lat: +(51.47 + Math.random() * 0.1).toFixed(5),
    lng: +(-0.2 + Math.random() * 0.2).toFixed(5),
  };
}

// Minutes between adhan and iqamah, plus Friday prayer start times
const DEFAULT_IQAMAH = { fajr: 20, dhuhr: 10, asr: 10, maghrib: 5, isha: 10 };
const DEFAULT_JUMUAH = ['13:30'];
const PRAYERS = Object.keys(DEFAULT_IQAMAH);

// Fictional addresses and timetables for the sample mosques
const SAMPLE_DETAILS = [
  { address: '18 Fairview Road, London N4', iqamah: { fajr: 20, dhuhr: 15, asr: 10, maghrib: 5, isha: 15 }, jumuah: ['13:15', '14:15'] },
  { address: '7 Weaver Street, London E1', iqamah: { fajr: 15, dhuhr: 10, asr: 10, maghrib: 5, isha: 10 }, jumuah: ['13:30'] },
  { address: '42 Lantern Walk, London SE1', iqamah: { fajr: 25, dhuhr: 10, asr: 15, maghrib: 7, isha: 10 }, jumuah: ['13:00'] },
  { address: '1 Crescent Square, London W1', iqamah: { fajr: 20, dhuhr: 15, asr: 15, maghrib: 10, isha: 15 }, jumuah: ['12:45', '13:45', '14:45'] },
  { address: '95 Orchard Hill, London E15', iqamah: { fajr: 20, dhuhr: 10, asr: 10, maghrib: 5, isha: 10 }, jumuah: ['13:30'] },
  { address: '3 Willow Embankment, London SW3', iqamah: { fajr: 30, dhuhr: 10, asr: 10, maghrib: 5, isha: 20 }, jumuah: ['13:15', '14:00'] },
];

const SAMPLE_DATA = [
  { name: 'Masjid Al-Noor', district: 'North District', men: [1200, 640], women: [500, 210], parking: [150, 92] },
  { name: 'Masjid Al-Rahma', district: 'Old Town', men: [800, 760], women: [300, 270], parking: [60, 58] },
  { name: 'Masjid At-Taqwa', district: 'Riverside', men: [600, 150], women: [250, 40], parking: [80, 21] },
  { name: 'Grand Mosque', district: 'City Center', men: [3000, 2350], women: [1200, 880], parking: [400, 371] },
  { name: 'Masjid Al-Huda', district: 'East Hills', men: [450, 450], women: [150, 120], parking: [40, 40] },
  { name: 'Masjid As-Salam', district: 'Riverside', men: [900, 310], women: [350, 95], parking: [120, 44] },
].map((m, i) => ({
  id: i + 1,
  name: m.name,
  district: m.district,
  location: { lat: SAMPLE_LOCATIONS[i][0], lng: SAMPLE_LOCATIONS[i][1] },
  ...structuredClone(SAMPLE_DETAILS[i]),
  sections: Object.fromEntries(
    SECTIONS.map((s) => [s, { capacity: m[s][0], current: m[s][1] }])
  ),
  updatedAt: new Date().toISOString(),
}));

let mosques = [];

async function load() {
  if (existsSync(DATA_FILE)) {
    mosques = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    // Migrate older data files that were saved before locations existed
    let migrated = false;
    for (const m of mosques) {
      if (!m.location) {
        const sample = SAMPLE_LOCATIONS[m.id - 1];
        m.location = sample ? { lat: sample[0], lng: sample[1] } : randomLondonLocation();
        migrated = true;
      }
      if (m.address === undefined || !m.iqamah || !m.jumuah) {
        const sample = SAMPLE_DETAILS[m.id - 1];
        m.address ??= sample?.address ?? '';
        m.iqamah ??= structuredClone(sample?.iqamah ?? DEFAULT_IQAMAH);
        m.jumuah ??= [...(sample?.jumuah ?? DEFAULT_JUMUAH)];
        migrated = true;
      }
    }
    if (migrated) await save();
  } else {
    mosques = SAMPLE_DATA;
    await save();
  }
}

let saving = Promise.resolve();
function save() {
  // Serialize writes so concurrent requests never interleave file writes.
  saving = saving.then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(DATA_FILE, JSON.stringify(mosques, null, 2));
  });
  return saving;
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const findMosque = (id) => mosques.find((m) => m.id === Number(id));

function toInt(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : NaN;
}

// ---------- API ----------

app.get('/api/mosques', (req, res) => {
  res.json({ mosques, simulation: simulation.enabled });
});

// Add a mosque
app.post('/api/mosques', async (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const district = String(req.body?.district ?? '').trim() || 'Unassigned';
  if (!name) return res.status(400).json({ error: 'Name is required' });

  const sections = {};
  for (const s of SECTIONS) {
    const capacity = toInt(req.body?.[s] ?? 0);
    if (!(capacity >= 0)) return res.status(400).json({ error: `Invalid ${s} capacity` });
    sections[s] = { capacity, current: 0 };
  }
  if (sections.men.capacity + sections.women.capacity === 0) {
    return res.status(400).json({ error: 'Prayer hall capacity must be greater than 0' });
  }

  let location = randomLondonLocation();
  const hasLat = String(req.body?.lat ?? '').trim() !== '';
  const hasLng = String(req.body?.lng ?? '').trim() !== '';
  if (hasLat || hasLng) {
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    if (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180)) {
      return res.status(400).json({ error: 'Provide both a valid latitude and longitude, or leave both empty' });
    }
    location = { lat, lng };
  }

  const mosque = {
    id: Math.max(0, ...mosques.map((m) => m.id)) + 1,
    name,
    district,
    address: String(req.body?.address ?? '').trim().slice(0, 120),
    location,
    sections,
    iqamah: { ...DEFAULT_IQAMAH },
    jumuah: [...DEFAULT_JUMUAH],
    updatedAt: new Date().toISOString(),
  };
  mosques.push(mosque);
  await save();
  res.status(201).json(mosque);
});

// Adjust the current count of one section: { section, delta } or { section, current }
app.patch('/api/mosques/:id/count', async (req, res) => {
  const mosque = findMosque(req.params.id);
  if (!mosque) return res.status(404).json({ error: 'Not found' });
  const section = mosque.sections[req.body?.section];
  if (!section) return res.status(400).json({ error: 'Unknown section' });

  let next;
  if (req.body.current !== undefined) next = toInt(req.body.current);
  else next = section.current + toInt(req.body.delta);
  if (Number.isNaN(next)) return res.status(400).json({ error: 'Invalid number' });

  section.current = clamp(next, 0, section.capacity);
  mosque.updatedAt = new Date().toISOString();
  await save();
  res.json(mosque);
});

// Edit directory details: { address, iqamah: { fajr: 20, ... }, jumuah: ['13:15', ...] }
app.patch('/api/mosques/:id/details', async (req, res) => {
  const mosque = findMosque(req.params.id);
  if (!mosque) return res.status(404).json({ error: 'Not found' });
  const body = req.body ?? {};

  if (body.address !== undefined) mosque.address = String(body.address).trim().slice(0, 120);

  if (body.iqamah !== undefined) {
    const iqamah = {};
    for (const p of PRAYERS) {
      const n = toInt(body.iqamah?.[p]);
      if (!(n >= 0 && n <= 120)) return res.status(400).json({ error: `Iqamah offset for ${p} must be 0–120 minutes` });
      iqamah[p] = n;
    }
    mosque.iqamah = iqamah;
  }

  if (body.jumuah !== undefined) {
    const list = (Array.isArray(body.jumuah) ? body.jumuah : String(body.jumuah).split(','))
      .map((t) => String(t).trim()).filter(Boolean);
    const bad = list.find((t) => !/^([01]?\d|2[0-3]):[0-5]\d$/.test(t));
    if (bad) return res.status(400).json({ error: `Invalid Jumu'ah time "${bad}" (use HH:MM)` });
    mosque.jumuah = list.map((t) => t.padStart(5, '0')).sort();
  }

  mosque.updatedAt = new Date().toISOString();
  await save();
  res.json(mosque);
});

// Reset all counts of a mosque to zero (e.g. after prayer)
app.post('/api/mosques/:id/reset', async (req, res) => {
  const mosque = findMosque(req.params.id);
  if (!mosque) return res.status(404).json({ error: 'Not found' });
  for (const s of SECTIONS) mosque.sections[s].current = 0;
  mosque.updatedAt = new Date().toISOString();
  await save();
  res.json(mosque);
});

app.delete('/api/mosques/:id', async (req, res) => {
  const before = mosques.length;
  mosques = mosques.filter((m) => m.id !== Number(req.params.id));
  if (mosques.length === before) return res.status(404).json({ error: 'Not found' });
  await save();
  res.status(204).end();
});

// ---------- CSV import / export ----------
//
// The browser parses the CSV into objects ({ header: value }) and sends them here.
// Headers are matched loosely so files exported from the table, from Excel, or
// written by hand all work. Accepted columns (case/spacing/punctuation ignored):
//   name, district, latitude/lat, longitude/lng/lon
//   men_capacity, men_current, women_capacity, women_current,
//   parking_capacity, parking_current
// A section column without capacity/current (e.g. "Men's hall") may hold
// "current / capacity", matching the dashboard's table view.

const MAX_IMPORT_ROWS = 1000;

function classifyHeader(raw) {
  const h = String(raw).toLowerCase().replace(/[^a-z]/g, '');
  if (['name', 'mosque', 'mosquename'].includes(h)) return { field: 'name' };
  if (['district', 'area', 'neighbourhood', 'neighborhood'].includes(h)) return { field: 'district' };
  if (['address', 'streetaddress', 'street'].includes(h)) return { field: 'address' };
  if (['lat', 'latitude'].includes(h)) return { field: 'lat' };
  if (['lng', 'lon', 'long', 'longitude'].includes(h)) return { field: 'lng' };

  let section = null;
  if (/women|female|ladies|sisters/.test(h)) section = 'women';
  else if (/men|male|brothers/.test(h)) section = 'men';
  else if (/park/.test(h)) section = 'parking';
  if (!section) return null; // derived columns like "Status" or "Free spaces" are ignored

  if (/capacity|cap|total|max|spots|spaces/.test(h)) return { section, metric: 'capacity' };
  if (/current|count|now|occupied|present|attendance|used/.test(h)) return { section, metric: 'current' };
  return { section, metric: 'combined' };
}

function parseIntCell(value) {
  const s = String(value ?? '').replace(/[\s,_]/g, '');
  if (s === '') return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(Number(s)) : NaN;
}

function parseImportRow(raw) {
  const out = { sections: {} };
  for (const s of SECTIONS) out.sections[s] = { capacity: null, current: null };

  for (const [header, value] of Object.entries(raw)) {
    const c = classifyHeader(header);
    if (!c) continue;
    const text = String(value ?? '').trim();
    if (c.field) { out[c.field] = text; continue; }
    const sec = out.sections[c.section];
    if (c.metric === 'combined') {
      const m = text.match(/^([\d,\s]+)\s*\/\s*([\d,\s]+)$/);
      if (m) { sec.current = parseIntCell(m[1]); sec.capacity = parseIntCell(m[2]); }
      else if (text) sec.capacity = parseIntCell(text);
    } else {
      sec[c.metric] = parseIntCell(text);
    }
  }

  const errors = [];
  const name = (out.name || '').trim();
  if (!name) errors.push('missing name');

  const sections = {};
  for (const s of SECTIONS) {
    let { capacity, current } = out.sections[s];
    capacity ??= 0;
    current ??= 0;
    if (Number.isNaN(capacity) || capacity < 0) errors.push(`invalid ${s} capacity`);
    else if (Number.isNaN(current) || current < 0) errors.push(`invalid ${s} current`);
    else if (current > capacity) errors.push(`${s} current (${current}) exceeds capacity (${capacity})`);
    sections[s] = { capacity, current };
  }
  if (!errors.length && sections.men.capacity + sections.women.capacity === 0) {
    errors.push('prayer hall capacity is 0');
  }

  let location = null;
  const latText = (out.lat || '').replace(',', '.');
  const lngText = (out.lng || '').replace(',', '.');
  if (latText || lngText) {
    const lat = Number(latText), lng = Number(lngText);
    if (!latText || !lngText || !(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180)) {
      errors.push('invalid latitude/longitude');
    } else location = { lat, lng };
  }

  return {
    errors,
    data: {
      name, district: (out.district || '').trim() || 'Unassigned',
      address: (out.address || '').trim().slice(0, 120), sections, location,
    },
  };
}

const sameMosque = (a, b) =>
  a.name.toLowerCase() === b.name.toLowerCase() &&
  a.district.toLowerCase() === b.district.toLowerCase();

// POST { rows: [{header: value}], mode: 'merge' | 'replace', dryRun: boolean }
app.post('/api/mosques/import', async (req, res) => {
  const rows = req.body?.rows;
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  if (!Array.isArray(rows) || rows.length === 0) return res.status(400).json({ error: 'No rows found in file' });
  if (rows.length > MAX_IMPORT_ROWS) return res.status(400).json({ error: `Too many rows (max ${MAX_IMPORT_ROWS})` });

  const recognized = Object.keys(rows[0] ?? {}).some((h) => classifyHeader(h)?.field === 'name');
  if (!recognized) return res.status(400).json({ error: 'Could not find a "name" column in the file' });

  const base = mode === 'replace' ? [] : mosques.map((m) => structuredClone(m));
  let nextId = Math.max(0, ...mosques.map((m) => m.id)) + 1;
  const now = new Date().toISOString();
  const preview = [];
  let added = 0, updated = 0;

  rows.forEach((raw, i) => {
    const { errors, data } = parseImportRow(raw);
    const row = i + 2; // +1 for the header line, +1 for 1-based numbering
    if (errors.length) {
      preview.push({ row, name: data.name || '—', district: data.district, ok: false, error: errors.join('; ') });
      return;
    }
    const existing = base.find((m) => sameMosque(m, data));
    if (existing) {
      existing.sections = data.sections;
      if (data.location) existing.location = data.location;
      if (data.address) existing.address = data.address;
      existing.updatedAt = now;
      updated++;
    } else {
      base.push({
        id: nextId++, ...data, location: data.location ?? randomLondonLocation(),
        iqamah: { ...DEFAULT_IQAMAH }, jumuah: [...DEFAULT_JUMUAH], updatedAt: now,
      });
      added++;
    }
    preview.push({ row, name: data.name, district: data.district, ok: true, action: existing ? 'update' : 'add', sections: data.sections });
  });

  const skipped = preview.filter((p) => !p.ok).length;
  const removed = mode === 'replace' ? mosques.length : 0;
  if (!req.body?.dryRun) {
    if (added + updated === 0) return res.status(400).json({ error: 'No valid rows to import', preview });
    mosques = base;
    await save();
  }
  res.json({ mode, added, updated, skipped, removed, preview, dryRun: Boolean(req.body?.dryRun) });
});

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

app.get('/api/mosques.csv', (req, res) => {
  const header = ['name', 'district', 'men_capacity', 'men_current', 'women_capacity', 'women_current',
    'parking_capacity', 'parking_current', 'latitude', 'longitude', 'address'];
  const lines = mosques.map((m) => [
    m.name, m.district,
    m.sections.men.capacity, m.sections.men.current,
    m.sections.women.capacity, m.sections.women.current,
    m.sections.parking.capacity, m.sections.parking.current,
    m.location?.lat ?? '', m.location?.lng ?? '', m.address ?? '',
  ].map(csvCell).join(','));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mosques.csv"');
  res.send([header.join(','), ...lines].join('\r\n') + '\r\n');
});

// ---------- Live simulation (for demos: counts drift randomly) ----------

const simulation = { enabled: false, timer: null };

function simulateTick() {
  for (const m of mosques) {
    for (const s of SECTIONS) {
      const sec = m.sections[s];
      if (sec.capacity === 0) continue;
      const swing = Math.max(1, Math.round(sec.capacity * 0.04));
      const delta = Math.round((Math.random() * 2 - 0.9) * swing); // slight upward bias
      sec.current = clamp(sec.current + delta, 0, sec.capacity);
    }
    m.updatedAt = new Date().toISOString();
  }
  save();
}

app.post('/api/simulation', (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  clearInterval(simulation.timer);
  simulation.enabled = enabled;
  simulation.timer = enabled ? setInterval(simulateTick, 3000) : null;
  res.json({ simulation: enabled });
});

// ---------- Start ----------

await load();
app.listen(PORT, () => {
  console.log(`Mosque capacity dashboard running at http://localhost:${PORT}`);
});
