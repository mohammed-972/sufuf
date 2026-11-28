// Prayer time calculation from a location and date, using standard
// astronomical formulas (solar declination + equation of time).
// Times are returned as Date objects (absolute instants); format them in the
// mosque's time zone (Europe/London here) for display.

const PrayTimes = (() => {
  const METHODS = {
    MWL: { label: 'Muslim World League (18° / 17°)', fajr: 18, isha: 17 },
    ISNA: { label: 'ISNA (15° / 15°)', fajr: 15, isha: 15 },
    Egypt: { label: 'Egyptian Authority (19.5° / 17.5°)', fajr: 19.5, isha: 17.5 },
    Karachi: { label: 'Univ. of Karachi (18° / 18°)', fajr: 18, isha: 18 },
    Makkah: { label: 'Umm al-Qura (18.5° / 90 min)', fajr: 18.5, ishaMinutes: 90 },
  };

  const HIGH_LAT_RULES = {
    angle: 'Angle-based (recommended for UK)',
    seventh: 'One-seventh of the night',
    middle: 'Middle of the night',
    none: 'None',
  };

  const rad = (d) => (d * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const sin = (d) => Math.sin(rad(d));
  const cos = (d) => Math.cos(rad(d));
  const tan = (d) => Math.tan(rad(d));
  const arcsin = (x) => deg(Math.asin(x));
  const arccos = (x) => deg(Math.acos(x));
  const arctan2 = (y, x) => deg(Math.atan2(y, x));
  const arccot = (x) => deg(Math.atan(1 / x));
  const fix = (a, b) => { a -= b * Math.floor(a / b); return a < 0 ? a + b : a; };

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360);
    const q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = fix(arctan2(cos(e) * sin(L), cos(L)) / 15, 24);
    return { decl: arcsin(sin(e) * sin(L)), eqt: q / 15 - RA };
  }

  /**
   * @param {{y:number,m:number,d:number}} date  calendar date (m is 1-12)
   * @param {number} lat
   * @param {number} lng
   * @param {{method?:string, asr?:'standard'|'hanafi', highLat?:string}} opts
   * @returns {{fajr:Date,sunrise:Date,dhuhr:Date,asr:Date,maghrib:Date,isha:Date}}
   */
  function compute({ y, m, d }, lat, lng, opts = {}) {
    const method = METHODS[opts.method] || METHODS.MWL;
    const asrFactor = opts.asr === 'hanafi' ? 2 : 1;
    const rule = opts.highLat || 'angle';
    const jd = julian(y, m, d) - lng / (15 * 24);

    const midDay = (t) => fix(12 - sunPosition(jd + t).eqt, 24);
    const angleTime = (angle, t, ccw = false) => {
      const { decl } = sunPosition(jd + t);
      const T = arccos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
      return midDay(t) + (ccw ? -T : T);
    };
    const asrTime = (t) => {
      const { decl } = sunPosition(jd + t);
      return angleTime(-arccot(asrFactor + tan(Math.abs(lat - decl))), t);
    };

    // One refinement pass starting from typical times (as day fractions)
    const p = (h) => h / 24;
    const t = {
      fajr: angleTime(method.fajr, p(5), true),
      sunrise: angleTime(0.833, p(6), true),
      dhuhr: midDay(p(12)),
      asr: asrTime(p(13)),
      sunset: angleTime(0.833, p(18)),
      isha: method.isha != null ? angleTime(method.isha, p(18)) : NaN,
    };
    if (method.ishaMinutes) t.isha = t.sunset + method.ishaMinutes / 60;

    // High-latitude adjustment: in UK summers the sun may never reach 17-18° below
    // the horizon, so Fajr/Isha are capped to a portion of the night.
    if (rule !== 'none') {
      const night = fix(t.sunrise - t.sunset, 24);
      const portion = (angle) =>
        night * (rule === 'middle' ? 1 / 2 : rule === 'seventh' ? 1 / 7 : angle / 60);
      const fajrMax = portion(method.fajr);
      if (Number.isNaN(t.fajr) || fix(t.sunrise - t.fajr, 24) > fajrMax) t.fajr = t.sunrise - fajrMax;
      if (!method.ishaMinutes) {
        const ishaMax = portion(method.isha);
        if (Number.isNaN(t.isha) || fix(t.isha - t.sunset, 24) > ishaMax) t.isha = t.sunset + ishaMax;
      }
    }

    // Local solar hours -> absolute instants (UTC = solar time - longitude/15)
    const base = Date.UTC(y, m - 1, d);
    const toDate = (h) => (Number.isNaN(h) ? null : new Date(base + (h - lng / 15) * 3600e3));
    return {
      fajr: toDate(t.fajr),
      sunrise: toDate(t.sunrise),
      dhuhr: toDate(t.dhuhr),
      asr: toDate(t.asr),
      maghrib: toDate(t.sunset),
      isha: toDate(t.isha),
    };
  }

  return { compute, METHODS, HIGH_LAT_RULES };
})();
