/**
 * FB Cards – Cards for FRITZ!Box Tools (Home Assistant) – v2.6.0
 * Elf Lovelace-Karten / eleven dashboard cards für die Integration "FRITZ!Box Tools" (Domain: fritz).
 * https://github.com/M-Rapske/fb-cards – MIT-Lizenz
 * Keine weiteren Abhängigkeiten. Entitäten werden automatisch erkannt.
 *
 *   custom:fritz-overview-card      Zustand des ganzen Netzes
 *   custom:fritz-internet-card      Status, Durchsatz, IP-Adressen, Neu verbinden
 *   custom:fritz-traffic-card       Verlauf, Tagesvolumen, Hochrechnung
 *   custom:fritz-line-card          Tarifabgleich, Leitungsqualität, Neuverbindungen
 *   custom:fritz-connections-card   Verbindungsbaum nach Zugangspunkt / Netzwerk
 *   custom:fritz-analysis-card      Diagnose schlechter Verbindungen
 *   custom:fritz-activity-card      Online-Verlauf, neue Geräte, Ereignisse
 *   custom:fritz-devices-card       Hersteller, unbekannte Geräte, Aufräumen
 *   custom:fritz-ip-card            IP-Adressen, DHCP-Bereich, freie Adressen
 *   custom:fritz-control-card       WLAN, Gäste-QR, Internetzugang, Ports, Rufumleitung
 *   custom:fritz-system-card        FRITZ!Box und Repeater: Firmware, Temperatur, Neustart
 */
(() => {
  const VERSION = '2.6.0';
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

  /* ───────────── Sprache ───────────── */
  // Die deutschen Texte sind zugleich die Schlüssel / the German texts double as keys. Tabelle: MSG
  const LANGS = ['de', 'en', 'nl', 'fr', 'it', 'es', 'pl'];
  let LANG = 'en', LOC = 'en', H12, UNKNOWN_AP = '', DICT = null;
  const tt = (key, ...a) => { const t = LANG === 'de' ? key.split('#')[0] : DICT?.get(key)?.[LANGS.indexOf(LANG) - 1] || DICT?.get(key)?.[0] || key; if (t.includes('^')) { const [few, more] = t.split('^'); MANY.set(few, more); return few; } return a.length ? t.replace(/\{(\d)\}/g, (_, i) => a[i] ?? '') : t; };
  const MANY = new Map();
  const BAND = { '2G': '2.4 GHz', '5G': '5 GHz', '6G': '6 GHz' };
  function setLang(l, h12) {
    const loc = String(l || 'en').replace('_', '-'), n = loc.split('-')[0].toLowerCase(), next = LANGS.includes(n) ? n : 'en';
    if (setLang.id === `${loc}|${h12}`) return false;
    setLang.id = `${loc}|${h12}`; LANG = next; H12 = h12; LOC = loc; try { new Intl.NumberFormat(LOC); } catch (e) { LOC = LANG; }
    UNKNOWN_AP = tt('Zugangspunkt unbekannt'); BAND['2G'] = `${(2.4).toLocaleString(LOC)} GHz`;
    return true;
  }
  const hassLang = (h) => setLang(h.locale?.language || h.language, { 12: true, 24: false }[h.locale?.time_format]);

  /* ───────────── Hilfen ───────────── */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bad = (s) => s == null || s === '' || s === 'unavailable' || s === 'unknown';
  const num = (st) => { if (!st || bad(st.state)) return null; const n = Number(st.state); return Number.isFinite(n) ? n : null; };
  const nf = (n, d = 0) => n == null || !Number.isFinite(Number(n)) ? '–' : Number(n).toLocaleString(LOC, { minimumFractionDigits: d, maximumFractionDigits: d });
  const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : MANY.has(many) && new Intl.PluralRules(LANG).select(n) === 'many' ? MANY.get(many) : many}`;
  const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

  // Umrechnung nach Mbit/s bzw. GB – Einheiten lassen sich in HA pro Entität ändern
  const RATE = { 'bit/s': 1e-6, 'kbit/s': 1e-3, 'Mbit/s': 1, 'Gbit/s': 1e3, 'B/s': 8e-6, 'kB/s': 8e-3, 'KB/s': 8e-3, 'MB/s': 8, 'GB/s': 8e3, 'KiB/s': 8.192e-3, 'MiB/s': 8.388608, 'GiB/s': 8589.934592 };
  const SIZE = { B: 1e-9, kB: 1e-6, KB: 1e-6, MB: 1e-3, GB: 1, TB: 1e3, KiB: 1.024e-6, MiB: 1.048576e-3, GiB: 1.073741824, TiB: 1099.511627776 };
  const rateFactor = (st) => RATE[st?.attributes?.unit_of_measurement] ?? 1;
  const sizeFactor = (st) => SIZE[st?.attributes?.unit_of_measurement] ?? 1;
  const mbit = (st) => { const n = num(st); return n == null ? null : n * rateFactor(st); };
  const gbyte = (st) => { const n = num(st); return n == null ? null : n * sizeFactor(st); };

  const rateParts = (m) => m == null || !Number.isFinite(m) ? ['–', ''] : m >= 1000 ? [nf(m / 1000, 2), 'Gbit/s'] : [nf(m, m < 100 ? 1 : 0), 'Mbit/s'];
  const fRate = (m) => rateParts(m).join(' ').trim();
  const fSize = (g) => g == null || !Number.isFinite(g) ? '–' : g >= 1000 ? `${nf(g / 1000, 2)} TB` : `${nf(g, g < 100 ? 1 : 0)} GB`;
  const fDur = (ms) => {
    if (ms == null || !Number.isFinite(ms)) return '–';
    const m = Math.round(Math.max(0, ms) / MIN);
    if (m < 1) return tt('unter 1 Min.');
    if (m < 60) return `${tt('{0} Min.', m)}`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${tt('{0} Std. {1} Min.', h, m % 60)}`;
    const d = Math.floor(h / 24);
    return `${tt('{0} {1} {2} Std.', d, d === 1 ? tt('Tag') : tt('Tage'), h % 24)}`;
  };
  const fTime = (t) => new Date(t).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit', hour12: H12 });
  const fDate = (t) => new Date(t).toLocaleString(LOC, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: H12 });
  const since = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? Date.now() - t : null; };

  /* ───────────── Icons (eigene, 24er Raster) ───────────── */
  const I = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    down: `<path d="M12 4v15M6 13l6 6 6-6"/>`, up: `<path d="M12 20V5M6 11l6-6 6 6"/>`,
    ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
    warn: `<path d="M12 4L2.8 20h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>`,
    bad: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
    wifi: `<path d="M2.5 9.5a14 14 0 0119 0M5.8 13a9 9 0 0112.4 0M9 16.4a4.4 4.4 0 016 0"/><path d="M12 19.8v.1"/>`,
    lan: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    box: '<rect x="3" y="12" width="18" height="7" rx="2"/><path d="M7 15.5v.1M10.5 15.5v.1M7 12L5 5M17 12l2-7"/>',
    chart: `<path d="M4 4v16h16"/><path d="M7.5 15l3.5-5 3 3 5-7"/>`,
    line: `<path d="M2.5 12h4l2.5-7 5 14 2.5-7h5"/>`,
    scan: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    sliders: `<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>`,
    refresh: `<path d="M20 5v5h-5M4 19v-5h5"/><path d="M5.5 9.5A7.5 7.5 0 0119 8l1 2M18.500 14.500A7.500 7.500 0 015 16l-1-2"/>`,
    power: `<path d="M12 3v8"/><path d="M6.500 6.500a8 8 0 1011 0"/>`,
    chev: `<path d="M7 10l5 5 5-5"/>`, out: `<path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/>`,
    port: `<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>`,
    phone: `<path d="M6 3h3l2 5-2.500 1.500a11 11 0 006 6L16 13l5 2v3c0 2-1.500 3-3 3C10 21 3 14 3 6c0-1.500 1-3 3-3z"/>`,
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.500-7 8-7s8 2 8 7"/>',
    tick: `<path d="M5 12.5l4.500 4.500L19 7.500"/>`,
    pin: `<path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/>`,
    phone2: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>', tablet: '<rect x="4.500" y="3" width="15" height="18" rx="2.500"/><path d="M11 18h2"/>',
    laptop: '<rect x="4.500" y="5" width="15" height="10.500" rx="1.500"/><path d="M2.500 19h19"/>', tv: '<rect x="2.500" y="4.500" width="19" height="12.500" rx="2"/><path d="M8 20.500h8"/>',
    printer: `<path d="M7 8V3.500h10V8M7 17H4V9.500A1.500 1.500 0 015.500 8h13A1.500 1.500 0 0120 9.500V17h-3"/><path d="M7 14h10v6.500H7z"/>`, cam: '<rect x="2.500" y="6.500" width="13" height="11" rx="2"/><path d="M15.500 11l6-3v8l-6-3"/>',
    speaker: '<rect x="6" y="2.500" width="12" height="19" rx="2.500"/><circle cx="12" cy="14.500" r="3.500"/><path d="M12 6.800v.1"/>', server: '<rect x="3.500" y="4" width="17" height="7" rx="2"/><rect x="3.500" y="13" width="17" height="7" rx="2"/><path d="M7.500 7.500v.1M7.500 16.500v.1"/>',
    game: '<rect x="2.500" y="7" width="19" height="10.500" rx="5"/><path d="M8 10.200v4M6 12.200h4M15.500 11.200v.1M17.500 13.400v.1"/>', robot: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.500" r="2.500"/><path d="M5 16h14"/>',
    thermo: `<path d="M10 14V5.500a2 2 0 014 0V14a4 4 0 11-4 0z"/><path d="M12 10v7"/>`, bulb: `<path d="M9 17c0-2.500-3-3.500-3-7.500a6 6 0 0112 0c0 4-3 5-3 7.500zM10 20.500h4"/>`, plug: `<path d="M8.500 3v5M15.500 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/>`,
    help: `<path d="M8.500 9a3.600 3.600 0 117 1c0 2.500-3.500 2.700-3.500 5M12 18.800v.1"/>`,
    x: `<path d="M6 6l12 12M18 6L6 18"/>`,
    eye: `<path d="M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>`,
  };
  const icon = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.info}</svg>`;

  /* ───────────── Erkennung der Entitäten ───────────── */
  // Rückfall über die entity_id, falls translation_key fehlt (deutsch und englisch)
  const FALLBACK = [
    ['link_noise_margin_sent', /link_upload_noise/], ['link_noise_margin_received', /link_download_noise/],
    ['link_attenuation_sent', /link_upload_power/], ['link_attenuation_received', /link_download_power/],
    ['link_kb_s_sent', /link_upload_throughput/], ['link_kb_s_received', /link_download_throughput/],
    ['external_ipv6', /ext\w*_ipv6/], ['external_ip', /ext\w*_ip(v4)?(_|$)/],
    ['connection_uptime', /(connection_uptime|verbindungsdauer|verbindungszeit)/],
    ['cpu_temperature', /cpu_temp/], ['kb_s_sent', /(?<!max_connection_)upload_(throughput|durchsatz)$/],
    ['kb_s_received', /(?<!max_connection_)download_(throughput|durchsatz)$/],
    ['max_kb_s_sent', /max_connection_upload/], ['max_kb_s_received', /max_connection_download/],
    ['gb_sent', /gb_sent$/], ['gb_received', /gb_received$/],
  ];
  const roleOf = (e, st) => {
    const [dom, id] = e.entity_id.split('.'), tk = e.translation_key, a = st?.attributes || {}, dc = a.device_class;
    switch (dom) {
      case 'device_tracker': return 'tracker';
      case 'update': return 'update';
      case 'image': return 'guest_qr';
      case 'binary_sensor': return tk || (dc === 'plug' ? 'is_linked' : 'is_connected');
      case 'button': return tk || (dc === 'restart' ? (/reconnect|neu_?verbinden/.test(id) ? 'reconnect' : 'reboot') : /wake/.test(id) ? 'wake_on_lan' : 'button');
      case 'switch':
        if (tk?.startsWith('wi_fi')) return 'wifi';
        if (tk === 'internet_access') return 'internet_access';
        if ('external_port' in a) return 'port';
        if ('deflection_to_number' in a) return 'deflection';
        if ('bssid' in a) return 'wifi';
        if (/call_deflection|rufumleitung/.test(id)) return 'deflection';
        if (/port_forward|portfreigabe/.test(id)) return 'port';
        if (/internet(_access|zugang)|internetzugriff/.test(id)) return 'internet_access';
        return /wi_?fi|wlan/.test(id) ? 'wifi' : 'switch';
      case 'sensor':
        if (tk) return tk;
        if (dc === 'signal_strength') return 'signal_strength';
        for (const [r, re] of FALLBACK) if (re.test(id)) return r;
        if (dc === 'timestamp' || dc === 'uptime') return 'device_uptime';
        return 'sensor';
    }
    return dom;
  };

  let cache = {};
  function discover(hass) {
    if (cache.e === hass.entities && cache.d === hass.devices && cache.n === Object.keys(hass.states).length) return cache.m;
    const byDev = new Map(), macToDev = new Map();
    for (const d of Object.values(hass.devices || {})) for (const [t, v] of d.connections || []) if (t === 'mac') macToDev.set(String(v).toLowerCase(), d.id);
    for (const e of Object.values(hass.entities || {})) {
      if (e.platform !== 'fritz' || e.hidden) continue;
      const st = hass.states[e.entity_id];
      const mac = st?.attributes?.mac;
      const did = e.device_id || (mac && macToDev.get(String(mac).toLowerCase())) || e.entity_id;
      if (!byDev.has(did)) byDev.set(did, { id: did, dev: hass.devices?.[did] || null, r: {}, all: [] });
      const x = byDev.get(did), role = roleOf(e, st);
      x.all.push({ id: e.entity_id, role });
      if (!(role in x.r)) x.r[role] = e.entity_id;
    }
    const nodes = [], clients = [];
    for (const x of byDev.values()) {
      const isNode = (x.dev?.identifiers || []).some(([d]) => d === 'fritz') || x.r.external_ip || x.r.reboot || x.r.is_connected;
      if (isNode) nodes.push(x); else clients.push(x);
    }
    nodes.forEach((n) => { n.name = n.dev?.name_by_user || n.dev?.name || 'FRITZ!Box'; });
    nodes.sort((a, b) => !!b.r.external_ip - !!a.r.external_ip || !!b.r.is_connected - !!a.r.is_connected || a.name.localeCompare(b.name));
    cache = { e: hass.entities, d: hass.devices, n: Object.keys(hass.states).length, m: { nodes, clients } };
    return cache.m;
  }

  function clientList(hass, model) {
    const S = hass.states, out = [];
    for (const c of model.clients) {
      if (!c.r.tracker) continue;
      const t = S[c.r.tracker]; if (!t) continue;
      const a = t.attributes, type = String(a.connection_type || '').toUpperCase();
      const kind = /WLAN|WIFI/.test(type) ? 'wlan' : /LAN|ETHERNET/.test(type) ? 'lan' : '';
      const g = (r) => S[c.r[r]];
      out.push({
        key: c.id, r: c.r, tracker: c.r.tracker, online: t.state === 'home', state: t.state,
        name: c.dev?.name_by_user || c.dev?.name || a.friendly_name || a.host_name || c.r.tracker,
        ap: a.connected_to || UNKNOWN_AP, kind, type, ssid: a.ssid || '', ip: a.ip || '', mac: a.mac || '', host: a.host_name || '',
        last: a.last_time_reachable, signal: num(g('signal_strength')),
        down: mbit(g('link_download_rate')), up: mbit(g('link_upload_rate')),
        maxDown: mbit(g('link_max_download_rate')), maxUp: mbit(g('link_max_upload_rate')),
        access: g('internet_access')?.state,
      });
      out[out.length - 1] = remember(hass, out[out.length - 1]);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name, LOC, { numeric: true }));
  }

  /* ───────────── Bewertung ───────────── */
  const sigLevel = (s, cfg = {}) => {
    const weak = cfg.signal_weak ?? -75, ok = cfg.signal_ok ?? -67;
    if (s == null) return null;
    if (s >= ok + 10) return { n: 4, c: 'good', t: tt('sehr gut') };
    if (s >= ok) return { n: 3, c: 'good', t: tt('gut') };
    if (s >= weak) return { n: 2, c: 'warn', t: tt('mittel') };
    return { n: 1, c: 'crit', t: tt('schwach') };
  };
  const bars = (s, cfg) => {
    const l = sigLevel(s, cfg); if (!l) return '';
    return `<svg class="bars ${l.c}" viewBox="0 0 18 14" role="img" aria-label="${tt('Signal {0}', l.t)}">${[0, 1, 2, 3].map((i) => `<rect class="${i < l.n ? 'on' : ''}" x="${i * 4.700}" y="${10 - i * 3.200}" width="3.200" height="${4 + i * 3.200}" rx="1"/>`).join('')}</svg>`;
  };
  const pill = (c, t) => `<span class="pill ${c}">${icon({ good: 'ok', warn: 'warn', crit: 'bad' }[c] || 'info')}${esc(t)}</span>`;

  /* ───────────── Verlauf und Statistik ───────────── */
  async function history(hass, ids, start, end = Date.now()) {
    const out = {};
    ids = ids.filter(Boolean);
    for (let i = 0; i < ids.length; i += 15) {
      const r = await hass.callWS({
        type: 'history/history_during_period', start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(),
        entity_ids: ids.slice(i, i + 15), include_start_time_state: true, significant_changes_only: false, minimal_response: true, no_attributes: true,
      });
      for (const [k, v] of Object.entries(r || {})) out[k] = v.map((x) => ({ s: x.s, t: Math.max(start, (x.lc ?? x.lu) * 1000) }));
    }
    return out;
  }
  const statistics = (hass, ids, start, period, types) => {
    ids = ids.filter(Boolean);
    return ids.length ? hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(start).toISOString(), statistic_ids: ids, period, types }).then((x) => x || {}) : Promise.resolve({});
  };
  const ms = (v) => typeof v === 'number' ? v : Date.parse(v);

  // Zeitgewichteter Mittelwert je Abschnitt
  function buckets(rows, t0, t1, n, f = 1) {
    const w = (t1 - t0) / n, sum = new Float64Array(n), dur = new Float64Array(n);
    (rows || []).forEach((r, i) => {
      const v = bad(r.s) ? NaN : Number(r.s); if (!Number.isFinite(v)) return;
      let a = Math.max(t0, r.t); const e = Math.min(t1, rows[i + 1]?.t ?? t1);
      while (a < e) {
        const b = Math.min(n - 1, Math.floor((a - t0) / w)), be = b === n - 1 ? t1 : t0 + (b + 1) * w, x = Math.min(e, be);
        if (x <= a) break;
        sum[b] += v * f * (x - a); dur[b] += x - a; a = x;
      }
    });
    return Array.from(sum, (s, i) => [t0 + (i + 0.5) * w, dur[i] ? s / dur[i] : null]);
  }

  /* ───────────── Diagramm ───────────── */
  const nice = (m) => { if (!(m > 0)) return 1; const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 2.5, 5, 10].map((k) => k * p).find((v) => v >= m); };
  const pathOf = (pts, x, y) => { let d = '', pen = false; for (const [t, v] of pts) { if (v == null) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; } return d; };
  function chart({ w, h, t0, t1, series, long }) {
    const L = 40, R = 6, T = 8, B = 26, top = nice(Math.max(0.1, ...series.flatMap((s) => s.pts.map((p) => p[1] ?? 0))));
    const x = (t) => L + (t - t0) / (t1 - t0) * (w - L - R), y = (v) => h - B - v / top * (h - T - B);
    const grid = [0, .5, 1].map((k) => `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(top * k)}" y2="${y(top * k)}"/><text class="ax" x="${L - 6}" y="${y(top * k) + 3.5}" text-anchor="end">${nf(top * k, top * k < 10 && (top * k) % 1 ? 1 : 0)}</text>`).join('');
    const n = w < 420 ? 3 : 5;
    const ticks = Array.from({ length: n }, (_, i) => { const t = t0 + (t1 - t0) * i / (n - 1); return `<text class="ax" x="${x(t)}" y="${h - 4}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${long ? new Date(t).toLocaleDateString(LOC, { day: '2-digit', month: '2-digit' }) : fTime(t)}</text>`; }).join('');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${tt('Verlauf {0} in Mbit/s', series.map((s) => s.name).join(tt(' und ')))}">${grid}${ticks}${series.map((s) => `<path class="ar ${s.c}" d="${areaOf(s.pts, x, y, h - B)}"/><path class="ln ${s.c}" d="${pathOf(s.pts, x, y)}"/>`).join('')}</svg>`;
  }
  const areaOf = (pts, x, y, base) => { let d = '', run = []; const end = () => { if (run.length > 1) d += `${pathOf(run, x, y)}L${x(run[run.length - 1][0]).toFixed(1)} ${base}L${x(run[0][0]).toFixed(1)} ${base}Z`; run = []; }; for (const p of pts) p[1] == null ? end() : run.push(p); end(); return d; };
  function spark(pts, c, w = 120, h = 30, lo, hi) {
    const v = pts.map((p) => p[1]).filter((q) => q != null); if (v.length < 2) return '';
    const a = lo ?? 0, b = Math.max(hi ?? Math.max(...v), a + 0.1), t0 = pts[0][0], t1 = pts[pts.length - 1][0], X = (t) => (t - t0) / ((t1 - t0) || 1) * w, Y = (q) => h - 2 - (Math.min(b, Math.max(a, q)) - a) / (b - a) * (h - 4);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="ar ${c}" d="${areaOf(pts, X, Y, h)}"/><path class="ln ${c}" d="${pathOf(pts, X, Y)}"/></svg>`;
  }

  /* ───────────── DOM-Abgleich: erhält Fokus, Eingaben und Animationen ───────────── */
  function patch(a, b) {
    const old = [...a.childNodes], keyed = new Map();
    old.forEach((n) => n.nodeType === 1 && n.dataset?.k && keyed.set(n.dataset.k, n));
    const used = new Set(); let p = 0, i = 0;
    for (const nb of [...b.childNodes]) {
      const k = nb.nodeType === 1 && nb.dataset?.k; let m = null;
      if (k) { m = keyed.get(k); if (m && (used.has(m) || m.nodeName !== nb.nodeName)) m = null; } else {
        while (p < old.length && (used.has(old[p]) || old[p].dataset?.k)) p++;
        if (p < old.length && old[p].nodeName === nb.nodeName) m = old[p++];
      }
      if (m) {
        used.add(m);
        if (m.nodeType === 3) { if (m.data !== nb.data) m.data = nb.data; } else if (m.nodeType === 1 && !m.hasAttribute('data-static')) {
          for (const { name } of [...m.attributes]) if (!nb.hasAttribute(name)) m.removeAttribute(name);
          for (const { name, value } of [...nb.attributes]) if (m.getAttribute(name) !== value) m.setAttribute(name, value);
          patch(m, nb);
        }
      } else m = nb;
      if (a.childNodes[i] !== m) a.insertBefore(m, a.childNodes[i] || null);
      i++;
    }
    old.forEach((n) => { if (!used.has(n) && n.parentNode === a) n.remove(); });
  }

  /* ───────────── Abgeleitete Auswertungen (gemeinsamer Zwischenspeicher für alle Karten) ───────────── */
  const pool = new WeakMap();
  function shared(hass, key, ttl, fn) {
    if (!pool.has(hass.callWS)) pool.set(hass.callWS, new Map());
    const m = pool.get(hass.callWS), x = m.get(key);
    if (x && Date.now() - x.t < ttl) return x.p;
    const p = fn(); m.set(key, { t: Date.now(), p }); p.catch(() => { if (m.get(key)?.p === p) m.delete(key); });
    if (m.size > 24) m.delete(m.keys().next().value);
    return p;
  }

  // Sprünge der Verbindungszeit = Neuverbindung; is_connected liefert die Dauer
  function lineEvents(upRows, conRows) {
    const ev = []; let last = null;
    for (const r of upRows || []) { const t = Date.parse(r.s); if (!Number.isFinite(t)) continue; if (last != null && t - last > 2 * MIN) ev.push({ t, dur: null }); last = t; }
    (conRows || []).forEach((r, i, a) => {
      if (r.s !== 'off') return; const next = a.slice(i + 1).find((x) => x.s === 'on'), end = next ? next.t : Date.now(), dur = end - r.t;
      const hit = ev.find((e) => e.t >= r.t - 3 * MIN && e.t <= end + 3 * MIN);
      if (hit) hit.dur = dur; else ev.push({ t: r.t, dur, open: !next });
    });
    // An mindestens drei Tagen zur gleichen Uhrzeit: automatische Trennung
    const mod = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); }, near = (a, b) => { const x = Math.abs(mod(a) - mod(b)); return Math.min(x, 1440 - x) <= 30; };
    ev.forEach((e) => { e.auto = !e.open && new Set(ev.filter((f) => near(e.t, f.t)).map((f) => new Date(f.t).toDateString())).size >= 3; });
    return ev.sort((a, b) => b.t - a.t);
  }
  const lineWeek = (hass, box) => shared(hass, `line:${box.id}`, 9 * MIN, async () => {
    const r = box.r, t1 = Date.now(), t0 = t1 - 7 * DAY, h = await history(hass, [r.connection_uptime, r.is_connected], t0, t1), con = h[r.is_connected] || [];
    let known = 0, on = 0; con.forEach((x, i) => { const d = (con[i + 1]?.t ?? t1) - x.t; if (x.s === 'on') { on += d; known += d; } else if (x.s === 'off') known += d; });
    return { ev: lineEvents(h[r.connection_uptime], con), avail: known > HOUR ? on / known * 100 : null, t0, t1 };
  });

  // Offline-Abschnitte zwischen zwei Online-Phasen, kürzer als die Grenze
  function dropsOf(rows, limit) {
    const out = []; let start = null, seen = false;
    for (const r of rows || []) {
      if (r.s === 'home') { if (start != null && r.t - start < limit) out.push({ t: start, dur: r.t - start }); start = null; seen = true; }
      else if (r.s === 'not_home') { if (seen && start == null) start = r.t; }
      else { start = null; seen = false; }
    }
    return out;
  }
  // Fallen viele Geräte im selben Moment aus, liegt es am Netz, nicht am Gerät
  function collective(byKey, total) {
    const all = Object.entries(byKey).flatMap(([k, d]) => d.map((x) => ({ k, x }))).sort((a, b) => a.x.t - b.x.t), ev = [], need = Math.max(4, Math.ceil(total * 0.3));
    for (let i = 0; i < all.length;) {
      let j = i; while (j < all.length && all[j].x.t - all[i].x.t <= 2 * MIN) j++;
      const g = all.slice(i, j), ks = new Set(g.map((y) => y.k));
      if (ks.size >= need) { ev.push({ t: all[i].x.t, n: ks.size }); g.forEach((y) => { y.x.net = true; }); i = j; } else i++;
    }
    return ev;
  }
  const insight = (hass, cl, hours, short) => shared(hass, `ins:${hours}:${short}:${cl.map((c) => c.tracker + (c.r.signal_strength ? '+' : '')).join()}`, 9 * MIN, async () => {
    const t1 = Date.now(), t0 = t1 - hours * HOUR;
    const [h, s] = await Promise.all([history(hass, cl.map((c) => c.tracker), t0, t1),
      statistics(hass, cl.map((c) => c.r.signal_strength), t0, hours <= 24 ? '5minute' : 'hour', ['mean', 'min', 'max']).catch(() => ({}))]);
    const drops = {}, dev = {}, mid = new Date(); mid.setHours(0, 0, 0, 0);
    cl.forEach((c) => { drops[c.key] = dropsOf(h[c.tracker], short * MIN); });
    const net = collective(drops, cl.filter((c) => (h[c.tracker] || []).some((x) => x.s === 'home')).length);
    for (const c of cl) {
      const rows = h[c.tracker] || [], st = s[c.r.signal_strength] || [], ok = (k) => st.map((x) => x[k]).filter((v) => v != null), lo = ok('min'), hi = ok('max');
      const on = (from) => rows.reduce((q, r, i) => r.s === 'home' ? q + Math.max(0, (rows[i + 1]?.t ?? t1) - Math.max(from, r.t)) : q, 0);
      dev[c.key] = { rows, drops: drops[c.key].filter((d) => !d.net), sig: avg(ok('mean')), min: lo.length ? Math.min(...lo) : null, max: hi.length ? Math.max(...hi) : null, pts: st.map((x) => [ms(x.start), x.mean]), today: on(Math.max(t0, mid.getTime())), share: on(t0) / (t1 - t0) * 100 };
    }
    return { t0, t1, hours, dev, net };
  });

  const known = (h) => !!h?.rows.some((r) => r.s === 'home' || r.s === 'not_home');
  function assess(c, h, days, cfg) {
    const why = [], tips = [], weak = cfg.signal_weak ?? -75, ok = cfg.signal_ok ?? -67; let pen = 0;
    const sig = h.sig ?? c.signal, n = h.drops.length, perDay = n / days;
    if (c.kind !== 'lan' && sig != null) {
      if (sig < weak) { pen += sig < weak - 7 ? 60 : 46; why.push(tt('Schwaches Signal')); }
      else if (sig < ok) { pen += 22; why.push(tt('Mittleres Signal')); }
      if (h.min != null && h.max != null && h.max - h.min > 20 && sig < ok) { pen += 8; why.push(tt('Signal schwankt')); }
    }
    if (n) { pen += n === 1 ? 5 : Math.min(55, 4 + perDay * 8); why.push(plural(n, tt('Aussetzer#1'), tt('Aussetzer'))); }
    if (c.kind === 'wlan' && c.down != null && c.maxDown > 50 && c.down / c.maxDown < 0.15) { pen += 10; why.push(tt('Niedrige Linkrate')); }
    if (sig != null && sig < ok && c.kind !== 'lan') tips.push(tt('Bring das Gerät näher an einen Zugangspunkt oder stell einen Repeater auf halber Strecke auf.'), tt('Prüfe, ob es am nächstgelegenen Zugangspunkt hängt. WLAN am Gerät aus- und wieder einschalten erzwingt eine neue Wahl.'));
    if (sig != null && sig < ok && (c.band === '5 GHz' || c.band === '6 GHz')) tips.push(`${tt('Das Gerät funkt gerade mit {0}. Auf 2,4 GHz reicht das Signal weiter und kommt besser durch Wände.', c.band)}`);
    if (n > 1) {
      if (c.kind === 'lan') tips.push(tt('Tausche Netzwerkkabel und Port.'), tt('Stell den LAN-Port der FRITZ!Box von „Green Mode“ auf „Power Mode“.'), tt('Prüfe den Energiesparmodus der Netzwerkkarte.'));
      else if (sig == null || sig >= ok) tips.push(tt('Häufige Ursachen sind Energiesparmodus, ein schwaches Netzteil oder alte Firmware des Geräts.'), tt('Den Abmeldegrund zeigt die FRITZ!Box unter System → Ereignisse → WLAN.'));
      else tips.push(tt('Prüfe in der FRITZ!Box unter WLAN → Funkkanal die Belegung und lass den Kanal automatisch setzen.'));
    }
    if (c.kind === 'lan' && c.maxDown != null && c.maxDown <= 100) tips.push(tt('Die LAN-Verbindung läuft mit höchstens 100 Mbit/s. Kann das Gerät mehr, liegt es oft am Kabel oder am Port.'));
    const score = Math.max(0, Math.round(100 - pen)), blind = c.kind !== 'lan' && sig == null;
    return { score, why, tips, blind, sig, cls: score < 55 ? 'crit' : score < 80 ? 'warn' : blind ? 'none' : 'good' };
  }
  const judge = (cl, D, cfg) => cl.map((c) => { const h = D.dev[c.key]; return h && (c.online || h.rows.some((r) => r.s === 'home')) ? { c, h, a: assess(c, h, D.hours / 24, cfg) } : null; }).filter(Boolean).sort((a, b) => a.a.score - b.a.score);
  const apStats = (X, cfg) => [...X.reduce((m, x) => m.set(x.c.ap, [...(m.get(x.c.ap) || []), x]), new Map())].filter(([a]) => a !== UNKNOWN_AP).map(([ap, d]) => {
    const s = d.filter((x) => x.c.kind === 'wlan').map((x) => x.a.sig).filter((v) => v != null);
    return { ap, n: d.length, s: avg(s), sn: s.length, weak: s.filter((v) => v < (cfg.signal_weak ?? -75)).length, dr: d.reduce((q, x) => q + x.h.drops.length, 0) };
  }).sort((a, b) => b.n - a.n);
  function peakHour(X) {
    const n = Array(24).fill(0); X.forEach((x) => x.h.drops.forEach((d) => { n[new Date(d.t).getHours()]++; }));
    const sum = n.reduce((a, b) => a + b, 0); let best = 0, val = 0;
    for (let i = 0; i < 24; i++) { const v = n[i] + n[(i + 1) % 24]; if (v > val) { val = v; best = i; } }
    return { n, sum, best, val, clear: sum >= 5 && val / sum >= 0.35 };
  }
  const newDevices = (hass, m, box, cl) => {
    // Erst ab einem Tag nach Einrichtung der Integration, sonst wäre am Anfang alles neu
    const at = (id) => (hass.devices?.[id]?.created_at || 0) * 1000, base = at(box.id) + DAY;
    return cl.map((c) => ({ c, t: at(c.key) })).filter((x) => x.t > base && x.t > Date.now() - 7 * DAY).sort((a, b) => b.t - a.t);
  };

  /* ───────────── Hersteller und Identität ───────────── */
  // Die Liste wird einmal geladen und im Browser ausgewertet. MAC-Adressen verlassen das Gerät dabei nicht.
  // Ohne Internet: Datei als /config/www/oui.json ablegen, sie hat Vorrang.
  const OUI_URLS = ['/local/oui.json', 'https://cdn.jsdelivr.net/npm/oui-data@2/index.json'], OUI_KEY = 'fritz-cards-oui';
  const oui = { map: {}, busy: false, next: 0, subs: new Set() };
  try { oui.map = JSON.parse(localStorage.getItem(OUI_KEY)) || {}; } catch (e) { /* kein Speicher verfügbar */ }
  const hex = (mac) => String(mac || '').replace(/[^0-9a-f]/gi, '').toUpperCase();
  const isRandom = (mac) => { const h = hex(mac); return h.length === 12 && (parseInt(h.slice(0, 2), 16) & 2) === 2; };
  const cleanVendor = (v) => String(v || '').split('\n')[0].replace(/[,.]?\s*\b(co\.?,?\s*ltd|gmbh(\s*&\s*co\.?\s*kg)?|inc|incorporated|corp|corporation|ltd|limited|llc|ag|b\.?v|s\.?a|company|foundation|technology|technologies|electronics)\b\.?/gi, '').replace(/[\s,.]+$/, '').trim();
  async function loadVendors(macs) {
    const need = [...new Set(macs.filter((m) => hex(m).length === 12 && !isRandom(m)).map((m) => hex(m).slice(0, 6)))].filter((p) => !(p in oui.map));
    if (!need.length || oui.busy || Date.now() < oui.next) return;
    oui.busy = true; oui.next = Date.now() + HOUR;
    try {
      for (const u of OUI_URLS) {
        const db = await fetch(u).then((x) => x.ok ? x.json() : null).catch(() => null); if (!db) continue;
        need.forEach((p) => { oui.map[p] = cleanVendor(db[p] ?? db[p.toLowerCase()]); });
        try { localStorage.setItem(OUI_KEY, JSON.stringify(oui.map)); } catch (e) { /* kein Speicher verfügbar */ }
        break;
      }
    } finally { oui.busy = false; oui.subs.forEach((f) => f()); }
  }
  const HINTS = () => [[/iphone/i, 'iPhone'], [/ipad/i, 'iPad'], [/macbook|imac|mac-?mini/i, tt('Mac')], [/apple.?tv/i, tt('Apple TV')], [/bambu/i, tt('3D-Drucker')], [/shelly|allterco/i, tt('Shelly-Schaltgerät')], [/tasmota|esphome|^esp[-_]/i, tt('Smart-Home-Gerät')], [/tuya/i, tt('Smart-Home-Gerät (Tuya)')],
    [/fire.?tv|kindle|echo|amazon/i, tt('Amazon-Gerät, etwa Echo oder Fire TV')], [/chromecast|google.?(home|nest)|nest/i, tt('Google-Lautsprecher oder Chromecast')], [/sonos/i, tt('Sonos-Lautsprecher')], [/playstation|nintendo|xbox/i, tt('Spielkonsole')], [/synology|diskstation|qnap/i, 'NAS'], [/raspberry/i, tt('Raspberry Pi')],
    [/brother|canon|epson|kyocera|printer|drucker/i, tt('Drucker')], [/bravia|webos|lgwebostv|samsung.?tv|smart.?tv/i, tt('Fernseher')], [/roborock|dreame|roomba|irobot|ecovacs/i, tt('Saugroboter')], [/hikvision|dahua|reolink|camera|kamera/i, tt('Kamera')], [/vmware|qemu|virtualbox|proxmox/i, tt('Virtuelle Maschine')], [/^(desktop|laptop)-/i, tt('Windows-PC')], [/android|galaxy|pixel|redmi|oneplus/i, tt('Android-Gerät')], [/espressif/i, tt('Smart-Home-Gerät (ESP-Chip)')], [/signify|philips light/i, tt('Hue-Beleuchtung')]];
  const GENERIC = [/^pc[-_.]?([0-9a-f]{1,3}[-_.:]){2,}/i, /^([0-9a-f]{2}[-_.:]?){5}[0-9a-f]{2}$/i, /^\d+([-.]\d+){3}$/, /^(android|esp|espressif|device|wlan|host)[-_]?[0-9a-f]{4,}$/i, /^(unknown|unbekannt|localhost|espressif|android|wlan0|null|none|\*|-)?$/i];
  let knownLabel = '', fixedLabel = '';
  // Labels tragen den Namen der Sprache, in der sie angelegt wurden, und werden in jeder Sprache wiedererkannt
  const variants = (key) => [key, ...(DICT?.get(key) || [])], slug = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const hasLabel = (d, key, id) => (d?.labels || []).some((l) => l === id || variants(key).some((v) => slug(v) === l));
  const isFixed = (hass, key) => hasLabel(hass.devices?.[key], 'Feste IP', fixedLabel);
  const TRACKED = 'FRITZ!Box Tracked device';
  function identity(hass, c) {
    const dev = hass.devices?.[c.key], m = hex(c.mac), random = isRandom(c.mac), vendor = oui.map[m.slice(0, 6)] || '';
    // Kennt eine andere Integration dieselbe MAC-Adresse, ist ihr Eintrag genauer
    const sib = !m ? [] : macIndex(hass).get(m) || [], other = sib.find((d) => d.id !== c.key && d.model !== TRACKED && !(d.identifiers || []).some(([x]) => x === 'fritz')) || (dev && dev.model !== TRACKED && (dev.identifiers || []).length ? dev : null);
    const maker = other?.manufacturer && !/^FRITZ!$/.test(other.manufacturer) ? other.manufacturer : vendor;
    const hint = other?.model || c.model || HINTS().find(([re]) => re.test(c.name) || re.test(c.host) || re.test(maker))?.[1] || (random ? tt('Smartphone, Tablet oder Notebook') : '');
    const generic = GENERIC.some((re) => re.test(c.name.trim())), marked = hasLabel(dev, 'Bekannt', knownLabel), known = !!(marked || dev?.name_by_user || dev?.area_id || other);
    const born = (dev?.created_at || 0) * 1000;
    return { maker, vendor, random, hint, sure: !!(other?.model || c.model), generic, marked, known, unclear: !known && (generic || (random && !hint.length) || (born > Date.now() - 7 * DAY && born > 1e12)), born: born > 1e12 ? born : null, other };
  }
  const GLYPH = [['tablet', /ipad|tablet|kindle|galaxy.?tab/i], ['cam', /kamera|cam[eé]ra|c[aá]mara|cam\b|webcam|reolink|hikvision|dahua|klingel|doorbell/i], ['speaker', /lautsprecher|speaker|enceinte|altoparlante|altavoz|głośnik|sonos|echo|homepod|google.?home|nest|radio|receiver|soundbar/i], ['tv', /fernseh|t[eé]l[eé]vis|telewiz|tv\b|bravia|webos|chromecast|fire.?tv/i], ['game', /konsol|consol|playstation|\bps[45]\b|xbox|nintendo|switch.?(oled|lite)/i],
    ['printer', /drucker|imprimante|stampante|impresora|drukark|printer|brother|canon|epson|kyocera|officejet|laserjet/i], ['server', /\bnas\b|virtu|wirtu|server|synology|diskstation|qnap|raspberry|home.?assistant|proxmox|virtuell/i], ['robot', /saug|wisch|robo(t|rock)|roomba|dreame|mäher/i], ['laptop', /notebook|laptop|macbook|desktop|windows|\bpc\b|^pc[-_\d]|imac|\bmac\b/i], ['phone2', /phone|smartfon|m[oó]vil|handy|smartphone|android|pixel|galaxy|redmi|oneplus/i],
    ['thermo', /thermosta|termosta|heiz|klima|temperatur|wärme/i], ['bulb', /lamp|verlicht|[eé]clairage|ill?umin|oświetl|licht|light|hue|leuchte|wled/i], ['plug', /steckdose|smarthome|smart home|domoti|domóti|washing|charger|plug|shelly|tasmota|esp|smart-home|tuya|wallbox|wasch|trockner|spülmaschine|kühl|zähler|solar|wechselrichter/i]];
  const glyph = (c, i) => (!i?.generic && GLYPH.find(([, re]) => re.test(c.name))?.[0]) || GLYPH.find(([, re]) => re.test(`${i?.hint || ''} ${i?.maker || ''}`))?.[0] || (c.kind === 'lan' ? 'lan' : 'wifi');
  let macC = {};
  const macIndex = (hass) => {
    if (macC.d === hass.devices) return macC.m;
    const m = new Map(); for (const d of Object.values(hass.devices || {})) for (const [t, v] of d.connections || []) if (t === 'mac') { const k = hex(v); m.set(k, [...(m.get(k) || []), d]); }
    macC = { d: hass.devices, m }; return m;
  };
  const idText = (i, name = '') => [i.maker || (i.random ? tt('Zufällige MAC-Adresse') : tt('Hersteller unbekannt')), i.hint && !`${i.maker} ${name}`.toLowerCase().includes(i.hint.toLowerCase()) ? (i.sure ? i.hint : `${tt('vermutlich {0}', i.hint)}`) : ''].filter(Boolean).join(' · ');

  // Wann war ein Gerät verbunden und über welchen Zugangspunkt?
  // Online-Zeiten kommen vollständig aus dem Verlauf, der Zugangspunkt wird in jedem Abschnitt stichprobenartig gelesen.
  const visits = (hass, c, days) => shared(hass, `vis:${c.tracker}:${days}`, 2 * MIN, async () => {
    const id = c.tracker, t1 = Date.now(), t0 = t1 - days * DAY, rows = (await history(hass, [id], t0, t1))[id] || [], raw = [];
    rows.forEach((x, i) => { if (x.s === 'home') { const b = rows[i + 1]?.t ?? t1, l = raw[raw.length - 1]; if (l && x.t - l.b < 2 * MIN) l.b = b; else raw.push({ a: x.t, b }); } });
    let budget = 240;
    const at = async (t) => {
      if (budget-- <= 0) return null;
      const r = await hass.callWS({ type: 'history/history_during_period', start_time: new Date(t).toISOString(), end_time: new Date(t + 1000).toISOString(), entity_ids: [id], include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false });
      const a = r?.[id]?.[0]?.a; return a?.connected_to ? { t, ap: a.connected_to, ssid: a.ssid || '' } : null;
    };
    const V = raw.slice(-15).reverse(), total = raw.reduce((q, v) => q + v.b - v.a, 0);
    for (const v of V) {
      const len = v.b - v.a, n = Math.max(1, Math.min(72, Math.ceil(len / HOUR))), T = Array.from({ length: n }, (_, i) => v.a + Math.min(len / 2, 40e3) + (len - Math.min(len, 80e3)) * (n === 1 ? 0 : i / (n - 1)));
      const S = []; for (let i = 0; i < T.length; i += 6) S.push(...await Promise.all(T.slice(i, i + 6).map(at)));
      const P = S.filter(Boolean), seg = [];
      for (let i = 0; i < P.length; i++) {
        const l = seg[seg.length - 1];
        if (!l) seg.push({ ap: P[i].ap, ssid: P[i].ssid, a: v.a, b: v.b });
        else if (l.ap !== P[i].ap) { let lo = P[i - 1].t, hi = P[i].t; for (let k = 0; k < 4 && hi - lo > 3 * MIN; k++) { const q = await at((lo + hi) / 2); if (!q) break; if (q.ap === l.ap) lo = q.t; else hi = q.t; } l.b = hi; seg.push({ ap: P[i].ap, ssid: P[i].ssid, a: hi, b: v.b }); }
      }
      v.seg = seg; v.open = v.b >= t1 - 1000;
    }
    const by = new Map(); V.forEach((v) => v.seg.forEach((x) => by.set(x.ap, (by.get(x.ap) || 0) + x.b - x.a)));
    return { V, more: raw.length - V.length, total, from: rows[0]?.t > t0 + HOUR ? rows[0].t : null, empty: !rows.length, ap: [...by].sort((a, b) => b[1] - a[1]), last: raw.length ? raw[raw.length - 1].b : null };
  });

  /* ───────────── Gedächtnis: zuletzt bekannte und fest vergebene Adressen ───────────── */
  // Die Integration legt ein Gerät erst an, wenn die FRITZ!Box eine IP dazu meldet, und nennt offline keinen Zugangspunkt.
  // Deshalb merkt sich die Karte beides. Gespeichert wird im Benutzerprofil von Home Assistant, nicht im Browser.
  const BOOK = 'fritz_cards', book = { v: null, busy: false, next: 0, retry: 0 };
  const shape = (v) => ({ dev: {}, res: {}, dhcp: null, ...(v && typeof v === 'object' ? v : {}) });
  const readBook = async (hass) => shape((await hass.callWS({ type: 'frontend/get_user_data', key: BOOK }))?.value);
  async function editBook(hass, fn) {
    // Immer auf dem neuesten Stand ändern, damit mehrere offene Dashboards sich nichts überschreiben
    const v = await readBook(hass); fn(v);
    await hass.callWS({ type: 'frontend/set_user_data', key: BOOK, value: v });
    book.v = v; oui.subs.forEach((f) => f());
  }
  async function tickBook(hass, m) {
    if (book.busy || Date.now() < book.retry) return;
    if (!book.v) { book.busy = true; try { book.v = await readBook(hass); oui.subs.forEach((f) => f()); } catch (e) { book.retry = Date.now() + 5 * MIN; } finally { book.busy = false; } }
    if (!book.v || Date.now() < book.next) return;
    const up = {};
    for (const x of m.clients) {
      const a = hass.states[x.r.tracker]?.attributes; if (!a?.ip || !a.mac) continue;
      const k = hex(a.mac), o = book.v.dev[k], ap = a.connected_to || o?.ap || '';
      if (!o || o.ip !== a.ip || o.ap !== ap) up[k] = { ip: a.ip, ap };
    }
    if (!Object.keys(up).length) return;
    book.next = Date.now() + 5 * MIN; book.busy = true;
    try { await editBook(hass, (v) => Object.assign(v.dev, up)); } catch (e) { /* nächster Versuch später */ } finally { book.busy = false; }
  }
  /* ───────────── Mesh-Daten (Aktion fritz.get_mesh_info, neuere Home-Assistant-Versionen) ───────────── */
  const mesh = { v: null, busy: false, next: 0 };
  function parseMesh(topo, hosts) {
    const I = new Map(), nodes = new Map(), dev = {}, H = {};
    for (const n of topo?.nodes || []) { nodes.set(n.uid, n); for (const f of n.node_interfaces || []) I.set(f.uid, { f, n }); }
    const info = (f) => { const [t, b] = String(f?.name || '').split(':'); return { lan: f?.type === 'LAN', port: f?.type === 'LAN' && /^LAN$/i.test(t) && /^\w{1,8}$/.test(b || '') ? b : '', band: BAND[b] || '', chan: Number(f?.current_channel) || null, guest: /GUEST/i.test(f?.opmode || f?.op_mode || '') }; };
    const up = {}, chans = {};
    for (const n of nodes.values()) for (const f of n.node_interfaces || []) {
      const i = info(f); if (n.is_meshed && /^AP:/.test(f.name || '') && i.band && i.chan) ((chans[n.device_name] ??= {})[i.band] = i.chan);
      for (const l of f.node_links || []) {
        if (l.state !== 'CONNECTED') continue;
        const a = I.get(l.node_interface_1_uid), b = I.get(l.node_interface_2_uid); if (!a || !b) continue;
        if (a.n.is_meshed && b.n.is_meshed) {
          // Richtung: der Repeater hängt am Master bzw. mit seiner UPLINK-Schnittstelle am anderen Gerät
          const kid = b.n.mesh_role === 'slave' && (a.n.mesh_role === 'master' || /^UPLINK/.test(b.f.name || '')) ? b : a.n.mesh_role === 'slave' ? a : b, par = kid === b ? a : b, x = info(par.f), y = info(kid.f), mb = Math.max(l.cur_data_rate_tx || 0, l.cur_data_rate_rx || 0) / 1000, top = Math.max(l.max_data_rate_tx || 0, l.max_data_rate_rx || 0) / 1000;
          up[kid.n.device_name] = { to: par.n.device_name, lan: l.type === 'LAN', band: x.band || y.band, rate: mb || top || null, sig: l.type === 'WLAN' && Number(l.rx_rcpi) < 0 ? Number(l.rx_rcpi) : null };
        } else { const ap = a.n.is_meshed ? a : b, cl = ap === a ? b : a; if (ap.n.is_meshed) dev[hex(cl.f.mac_address)] = info(ap.f); }
      }
    }
    for (const h of hosts || []) if (h.MACAddress) H[hex(h.MACAddress)] = { ip: h.IPAddress || '', guest: !!h['X_AVM-DE_Guest'], vpn: !!h['X_AVM-DE_VPN'], model: h['X_AVM-DE_Model'] || '', active: !!h.Active };
    return { dev, H, up, chans };
  }
  async function tickMesh(hass, box) {
    if (mesh.busy || Date.now() < mesh.next || !hass.services?.fritz?.get_mesh_info || !box?.dev) return;
    mesh.busy = true; mesh.next = Date.now() + MIN;
    try {
      const x = await hass.callWS({ type: 'call_service', domain: 'fritz', service: 'get_mesh_info', service_data: { device_id: box.dev.id }, return_response: true });
      mesh.v = parseMesh(x?.response?.mesh_topology, x?.response?.hosts_attributes); oui.subs.forEach((f) => f());
    } catch (e) { mesh.v = null; mesh.next = Date.now() + 30 * MIN; } finally { mesh.busy = false; }
  }
  const remember = (hass, c) => {
    const mac = c.mac || (hass.devices?.[c.key]?.connections || []).find(([t]) => t === 'mac')?.[1]?.toUpperCase() || '', o = book.v?.dev[hex(mac)];
    const h = mesh.v?.H[hex(mac)], w = c.online ? mesh.v?.dev[hex(mac)] : null, ip = c.ip || h?.ip || '';
    return { ...c, mac, band: w?.band || '', chan: w?.chan || null, port: w?.port || '', guest: !!(h?.guest || w?.guest), vpn: !!h?.vpn, model: h?.model || '', ip: ip || o?.ip || '', ipOld: !ip && !!o?.ip, ap: c.ap === UNKNOWN_AP && !c.online && o?.ap ? o.ap : c.ap };
  };

  const rateNoise = (v) => v < 4 ? ['crit', tt('kritisch')] : v < 6 ? ['warn', tt('knapp')] : ['good', v >= 9 ? tt('gut') : tt('normal')];
  const rateAtt = (v) => v > 40 ? ['crit', tt('hoch')] : v > 25 ? ['warn', tt('erhöht')] : ['good', tt('gut')];

  /* ───────────── Stil ───────────── */
  const CSS = `
:host{display:block;container-type:inline-size;
 --tx:var(--primary-text-color,#191919);--mu:var(--secondary-text-color,#666);--sf:var(--ha-card-background,var(--card-background-color,#fff));
 --hl:var(--divider-color,rgba(127,127,127,.22));--fill:color-mix(in srgb,var(--tx) 4.5%,transparent);--fill2:color-mix(in srgb,var(--tx) 10%,transparent);
 --s1:#257de0;--s2:#f47230;--s3:#00b894;--good:#0aac23;--warn:#fbb315;--crit:#dc3c3d;--ac:var(--primary-color,#257de0);--ease:cubic-bezier(.2,.8,.2,1)}
:host(.dark){--s1:#338ced;--s2:#e76624;--s3:#00a888}
*{box-sizing:border-box}
ha-card,dialog{color:var(--tx);font-size:15px;line-height:1.45;font-variant-numeric:tabular-nums}
ha-card{display:block;padding:28px;height:100%;border-radius:var(--fritz-card-radius,28px);border:0;box-shadow:0 1px 2px rgba(0,0,0,.05),0 10px 30px -12px rgba(0,0,0,.14)}
button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:left;-webkit-tap-highlight-color:transparent}
button:focus-visible,a:focus-visible,input:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--ac);outline-offset:3px}
.i{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cap{font-size:13.5px;color:var(--mu)}.k1{color:var(--s1)}.k2{color:var(--s2)}.k3{color:var(--s3)}.sp{flex:1}
.hd{display:flex;align-items:center;gap:12px 16px;margin-bottom:26px;flex-wrap:wrap}.hd h2{font-size:22px;font-weight:650;letter-spacing:-.015em;margin:0;line-height:1.2}.hd .cap{margin-top:3px}
.sec{margin-top:34px}.sec>h3{font-size:16px;font-weight:620;margin:0 0 14px;display:flex;align-items:center;gap:10px;min-height:24px}.sec>h3 .cap{font-weight:400;margin-left:auto}
.fold{display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:9px 10px 9px 0;margin:-9px 0;letter-spacing:inherit;line-height:inherit}.fold>span{min-width:0;overflow-wrap:anywhere}.fold>.i,.hub>.i:last-child{width:20px;height:20px;color:var(--mu);stroke-width:2;transition:transform .25s var(--ease)}.hub>.i:last-child{color:inherit;opacity:.7;margin-left:auto}[aria-expanded=false]>.i:last-child{transform:rotate(-90deg)}
.sec>h3 .fold{flex:none;max-width:78%}.sec>h3 .cap{text-align:right}.hero .fold{display:inline;padding:0;margin:0}.hero .fold>.i{display:inline-block;vertical-align:middle;margin-left:8px}
.hd+.sec{margin-top:0}.hd.shut{margin-bottom:0}ha-card:has(>.hd.shut){padding:20px 28px}.sec.shut{margin-top:22px}.sec.shut>h3{margin-bottom:0}.sec.shut+.sec.shut{margin-top:14px}.hd+.sec.shut{margin-top:0}
.pill{display:inline-flex;align-items:center;gap:7px;font-size:13.5px;font-weight:560;padding:6px 14px 6px 9px;border-radius:99px;background:var(--fill);white-space:nowrap}.pill .i{width:17px;height:17px;stroke-width:2.2;color:var(--mu)}
.pill.good{background:color-mix(in srgb,var(--good) 13%,transparent)}.pill.warn{background:color-mix(in srgb,var(--warn) 20%,transparent)}.pill.crit{background:color-mix(in srgb,var(--crit) 14%,transparent)}
.pill.good .i,.c-good{color:var(--good)}.pill.warn .i,.c-warn{color:color-mix(in srgb,var(--warn) 78%,var(--tx))}.pill.crit .i,.c-crit{color:var(--crit)}.c-none{color:var(--mu)}
.tiles{display:flex;flex-wrap:wrap;gap:12px}.tiles>*{flex:1 1 142px}
.tile{background:var(--fill);border-radius:20px;padding:17px 18px;min-width:0;overflow-wrap:anywhere}.tile .cap{display:block;margin-bottom:3px}.tile b{font-size:18px;font-weight:620;letter-spacing:-.01em;line-height:1.3}.tile small{display:block;font-size:13px;color:var(--mu);margin-top:2px}.tile.mac b{font-size:13.5px!important;white-space:nowrap}.tile.sm b{font-size:15.5px;letter-spacing:0}.aps>*{flex-basis:220px!important}
.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:24px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:10px 20px;border-radius:99px;background:var(--fill);font-weight:570;font-size:14.5px;text-decoration:none;color:inherit;transition:background .2s,transform .2s}.btn:hover{background:var(--fill2)}.btn:active{transform:scale(.97)}.btn.arm{background:var(--crit);color:#fff}
.chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -28px;padding:3px 28px;scroll-snap-type:x proximity}.chips::-webkit-scrollbar{display:none}
.chip{flex:none;min-height:42px;padding:9px 17px;border-radius:99px;background:var(--fill);font-weight:560;font-size:14px;color:var(--mu);white-space:nowrap;transition:background .2s,color .2s}.chip:hover{background:var(--fill2)}.chip[aria-pressed=true]{background:var(--tx);color:var(--sf)}.chip span{opacity:.65;margin-left:5px;font-weight:450}
.seg{display:inline-flex;background:var(--fill);border-radius:99px;padding:4px}.seg button{padding:7px 14px;min-height:36px;border-radius:99px;font-size:13.5px;color:var(--mu);font-weight:560;white-space:nowrap}.seg button[aria-pressed=true]{background:var(--sf);color:var(--tx);box-shadow:0 1px 5px rgba(0,0,0,.16)}
:host(.dark) .seg button[aria-pressed=true]{background:var(--fill2)}
.flows{display:grid;grid-template-columns:1fr 1fr;gap:28px}.flow .lb{display:flex;align-items:center;gap:8px;font-size:14.5px}.flow .lb .t{color:var(--mu)}
.big{font-size:44px;font-weight:640;letter-spacing:-.035em;line-height:1.1;white-space:nowrap;margin-top:4px}.big small{font-size:15px;font-weight:500;color:var(--mu);letter-spacing:0;margin-left:6px}
.spark{width:100%;height:58px;display:block;margin:12px 0 14px}.ln{fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}.ar{fill:currentColor;opacity:.13;stroke:none}
.meter{height:8px;border-radius:8px;background:var(--fill2);overflow:hidden;margin:0 0 8px}.meter i{display:block;height:100%;border-radius:8px;background:currentColor;transition:width .8s var(--ease)}
.hero{display:grid;grid-template-columns:minmax(0,210px) minmax(0,1fr);gap:36px;align-items:center}.hero svg{width:100%;display:block}.ring{fill:none;stroke-width:13;stroke-linecap:round}.ring.bg{stroke:var(--fill2)}.ring.fg{stroke:currentColor;transition:stroke-dasharray 1s var(--ease)}
.hero h2{font-size:32px;line-height:1.12;font-weight:660;letter-spacing:-.028em;margin:0 0 6px;text-wrap:balance}
.legend{display:flex;flex-wrap:wrap;gap:14px 30px;margin-top:22px}.legend div{display:flex;gap:10px}.legend i{width:10px;height:10px;border-radius:50%;background:currentColor;margin-top:7px;flex:none}.legend b{display:block;font-size:20px;font-weight:630;color:var(--tx);line-height:1.2}
.fd{display:flex;gap:16px;padding:18px;border-radius:20px;background:var(--fill)}.fd+.fd{margin-top:10px}.fd b{font-weight:610;display:block;margin-bottom:3px}.fd>.i{width:24px;height:24px}
.plot{position:relative;touch-action:pan-y;min-height:230px}.plot svg{display:block}.grid{stroke:var(--hl);stroke-width:1}.ax{fill:var(--mu);font-size:12px}
.tip{position:absolute;inset:0;pointer-events:none}.tip i{position:absolute;top:8px;bottom:26px;width:1px;background:var(--mu)}.tip div{position:absolute;top:0;background:var(--sf);border-radius:14px;padding:10px 14px;font-size:13.5px;white-space:nowrap;box-shadow:0 6px 24px rgba(0,0,0,.22)}
.lg{display:flex;gap:22px;font-size:13.5px;color:var(--mu);margin:0 0 14px}.key{display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;margin-right:8px}
.cols{display:flex;align-items:flex-end;gap:10px;height:150px}.col{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:7px;height:100%;min-width:0;font-size:12.5px;color:var(--mu)}.col .st{width:100%;max-width:34px;display:flex;flex-direction:column;justify-content:flex-end;gap:2px;flex:1;min-height:0}.col .st i{display:block;background:currentColor;min-height:3px;border-radius:3px}.col .st i:first-child{border-radius:8px 8px 3px 3px}.col b{font-weight:560;color:var(--tx);font-size:12.5px;white-space:nowrap}
.hours{display:flex;align-items:flex-end;gap:3px;height:120px}.hours i{flex:1;border-radius:5px 5px 2px 2px;background:var(--fill2);min-height:4px}.hours i.on{background:var(--s1)}.hx{display:flex;justify-content:space-between;font-size:12.5px;color:var(--mu);margin-top:8px}
.scale .tr{position:relative;display:flex;gap:3px;height:8px;margin:14px 0 6px}.scale .tr i{border-radius:4px;opacity:.38}.scale .tr .p{position:absolute;top:-5px;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:var(--tx);border:4px solid var(--sf);box-shadow:0 1px 5px rgba(0,0,0,.35);opacity:1;transition:left .8s var(--ease)}
.b-good{background:var(--good)}.b-warn{background:var(--warn)}.b-crit{background:var(--crit)}.b-none{background:var(--mu)}
.week{display:flex;gap:6px}.week div{flex:1;text-align:center;font-size:12.5px;color:var(--mu);min-width:0}.week i{display:flex;align-items:center;justify-content:center;height:46px;border-radius:14px;background:color-mix(in srgb,var(--good) 15%,transparent);margin-bottom:7px;font-style:normal;font-weight:620;color:var(--tx);font-size:15px}.week i.w{background:color-mix(in srgb,var(--warn) 28%,transparent)}.week i.c{background:color-mix(in srgb,var(--crit) 24%,transparent)}.week i.n{background:var(--fill)}
.tree{position:relative;margin-top:22px}.tree>svg{position:absolute;inset:0;overflow:visible;pointer-events:none}.tree path{fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round}.tree path.trunk{stroke:var(--fill2);stroke-width:3}.tree path.mid{stroke-width:2.4;stroke-dasharray:8 6}.tree path.weak{stroke-width:2;stroke-dasharray:2 6}
.hub{position:absolute;display:flex;align-items:center;gap:12px;padding:0 20px 0 16px;height:56px;border-radius:20px;background:var(--tx);color:var(--sf);min-width:0;max-width:100%}.hub b{font-weight:620;line-height:1.2;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}.hub .cap{color:inherit;opacity:.72;display:block;line-height:1.3}
.nd{position:absolute;display:flex;align-items:center;gap:12px;height:54px;padding:0 14px 0 8px;border-radius:18px;background:var(--fill);min-width:0;transition:background .2s}.nd:hover{background:var(--fill2)}.nd.off{opacity:.62}.nd .g{width:38px;height:38px;border-radius:13px;display:flex;align-items:center;justify-content:center;flex:none;background:color-mix(in srgb,currentColor 15%,transparent)}.nd .m{flex:1;min-width:0;line-height:1.22}.nd .m b{font-weight:600;font-size:14.5px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}.nd .m .cap{display:block;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nd.more{justify-content:center;font-weight:570;font-size:14px;padding:0 14px}
.lines{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:20px;font-size:13px;color:var(--mu)}.lines span{display:flex;align-items:center;gap:8px}.lines svg{width:28px;height:6px}.lines path{fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round}
.ipm{display:grid;grid-template-columns:repeat(10,1fr);margin:18px -2px 0}.ipc{padding:2px;height:36px;min-width:0}.ipc.d{background:color-mix(in srgb,var(--s2) 17%,transparent)}.ipc.d0{border-radius:12px 0 0 12px}.ipc.d1{border-radius:0 12px 12px 0}.ipc i{display:flex;align-items:center;justify-content:center;height:100%;border-radius:9px;font-style:normal;font-size:12px;color:var(--mu);background:var(--fill)}.ipc.d i{background:none}.ipc i.fix,.ipc.d i.fix{background:color-mix(in srgb,var(--s3) 48%,var(--sf));color:var(--tx);font-weight:640}.ipc i.dyn,.ipc.d i.dyn{background:color-mix(in srgb,var(--s1) 42%,var(--sf));color:var(--tx);font-weight:640}.ipc i.box,.ipc.d i.box{background:var(--tx);color:var(--sf);font-weight:640}.ipc i.gone,.ipc.d i.gone{background:var(--sf);box-shadow:inset 0 0 0 2px var(--s1)}.ipc i.gone.fix,.ipc.d i.gone.fix{box-shadow:inset 0 0 0 2px var(--s3)}.ipc i.dup,.ipc.d i.dup{background:var(--crit);color:#fff}.ipc i.no{background:none;opacity:.35}button.ipc:hover i{outline:2px solid var(--tx);outline-offset:-2px}.ipc[aria-pressed=true] i{outline:3px solid var(--tx);outline-offset:-2px}
.ipl{display:flex;flex-wrap:wrap;gap:10px 20px;font-size:13px;color:var(--mu)}.ipl span{display:flex;align-items:center;gap:8px}.ipl i{width:16px;height:16px;border-radius:5px;flex:none}
.ipr{display:flex;align-items:center;border-radius:20px;background:var(--fill);min-width:0}.ipr>.o{flex:1;display:flex;align-items:center;gap:14px;padding:12px 6px 12px 12px;min-width:0;min-height:68px}.ipr .n{min-width:52px;height:40px;padding:0 8px;border-radius:13px;display:flex;align-items:center;justify-content:center;font-weight:640;flex:none;background:color-mix(in srgb,currentColor 18%,transparent)}.ipr .n span{color:var(--tx)}.ipr .m{min-width:0;flex:1}.ipr .m b{display:block;font-weight:600;overflow-wrap:anywhere;line-height:1.3}.ipr.gone .o{opacity:.62}.pin{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:var(--mu);flex:none;margin-right:8px;opacity:.55}.pin:hover{background:var(--fill2)}.pin[aria-pressed=true]{color:var(--s3);opacity:1}.pin[aria-pressed=true] .i{fill:currentColor;fill-opacity:.25}
.free{grid-column:1/-1;display:flex;gap:14px;align-items:center;padding:7px 16px;font-size:14px;color:var(--mu)}.free::after{content:"";flex:1;border-top:2px dotted var(--hl)}.rng{padding:20px;border-radius:26px;background:color-mix(in srgb,var(--s2) 9%,transparent)}.rng .ipr{background:var(--sf)}.rng .free::after{border-color:color-mix(in srgb,var(--s2) 45%,transparent)}
.devs{display:grid;grid-template-columns:repeat(auto-fill,minmax(236px,1fr));gap:10px;align-content:start}
.dev{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:20px;background:var(--fill);min-height:72px;min-width:0;width:100%;transition:background .2s,transform .2s}.dev:hover{background:var(--fill2)}.dev:active{transform:scale(.985)}.dev .m{flex:1;min-width:0}.dev .m b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dev .m .cap{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dev.off{opacity:.6}
.score{font-size:19px;font-weight:640;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:color-mix(in srgb,currentColor 15%,transparent)}.score span{color:var(--tx);font-size:16px}
.bars{width:25px;height:19px;flex:none}.bars rect{fill:var(--fill2)}.bars.good .on{fill:var(--good)}.bars.warn .on{fill:var(--warn)}.bars.crit .on{fill:var(--crit)}
input[type=search]{font:inherit;font-size:16px;color:inherit;background:var(--fill);border:0;border-radius:99px;padding:12px 20px;min-height:48px;width:100%;margin:12px 0 0;-webkit-appearance:none;appearance:none}input::placeholder{color:var(--mu)}
.tgs{display:flex;flex-wrap:wrap;gap:12px}.tgs>*{flex:1 1 158px}.tgs.w>*{flex-basis:230px}
.tg{display:flex;flex-direction:column;gap:18px;padding:18px;border-radius:22px;background:var(--fill);min-height:124px;justify-content:space-between;min-width:0;width:100%;transition:background .25s,transform .2s}.tg:active{transform:scale(.98)}.tg .i{width:25px;height:25px;color:var(--mu)}.tg b{display:block;font-weight:600;overflow-wrap:anywhere;line-height:1.3}.tg[aria-checked=true]{background:color-mix(in srgb,var(--ac) 17%,transparent)}.tg[aria-checked=true] .i{color:var(--ac)}.tg.arm{background:color-mix(in srgb,var(--crit) 20%,transparent)}.tg.arm .cap{color:var(--tx);font-weight:600}.tg:disabled{opacity:.45;cursor:default}
.tg.rw{flex-direction:row;align-items:center;min-height:68px;gap:14px;justify-content:flex-start;padding:14px 18px}
.tl{position:relative;height:24px;border-radius:8px;background:var(--fill2);overflow:hidden}.tl i{position:absolute;top:0;bottom:0;background:var(--s1)}.tl.lan i{background:var(--s3)}
.feed{position:relative;padding-left:30px}.feed::before{content:"";position:absolute;left:8px;top:12px;bottom:12px;width:2px;border-radius:2px;background:var(--fill2)}.ev{position:relative;padding:9px 0;display:flex;gap:14px;align-items:baseline}.ev::before{content:"";position:absolute;left:-27px;top:15px;width:10px;height:10px;border-radius:50%;background:var(--mu);box-shadow:0 0 0 4px var(--sf)}.ev.good::before{background:var(--good)}.ev.warn::before{background:var(--warn)}.ev.crit::before{background:var(--crit)}.ev .cap{margin-left:auto;white-space:nowrap}
.note{background:var(--fill);border-radius:20px;padding:16px 18px;font-size:14px;color:var(--mu);margin:16px 0 0}.note b{color:var(--tx)}
.qr{background:#fff;border-radius:22px;padding:16px;width:230px;max-width:100%;display:block;margin:20px auto 0}.empty{text-align:center;color:var(--mu);padding:44px 12px}
.unit+.unit{margin-top:36px}.unit.shut .t{margin-bottom:0}.unit.shut+.unit{margin-top:22px}.unit .t{display:flex;align-items:center;gap:16px;margin-bottom:18px}.unit .t>.i{width:34px;height:34px;color:var(--ac);stroke-width:1.5}.unit .t b{font-size:18px;font-weight:620}.unit .btns{margin-top:16px}
dialog{border:0;padding:30px;width:min(560px,calc(100vw - 32px));max-height:min(86vh,900px);border-radius:30px;background:var(--card-background-color,var(--sf));box-shadow:0 30px 90px rgba(0,0,0,.4);overflow:auto;overscroll-behavior:contain}dialog::backdrop{background:rgba(0,0,0,.5);backdrop-filter:blur(5px)}
dialog[open]{animation:in .32s var(--ease)}@keyframes in{from{opacity:0;transform:translateY(26px)}}dialog .hd{flex-wrap:nowrap;align-items:flex-start;position:sticky;top:-30px;z-index:2;background:inherit;margin:-30px -30px 0;padding:30px 30px 20px}dialog .hd>div{min-width:0;overflow-wrap:anywhere}.x{width:44px;height:44px;border-radius:50%;background:var(--fill);display:flex;align-items:center;justify-content:center;flex:none}
.visit{padding:16px 18px;border-radius:20px;background:var(--fill)}.visit+.visit{margin-top:10px}.visit .h{display:flex;gap:12px;align-items:baseline}.visit .h b{font-weight:600}.visit .h .cap{margin-left:auto;white-space:nowrap}.visit .s{display:flex;gap:10px;font-size:14px;margin-top:7px;align-items:baseline}.visit .s i{width:8px;height:8px;border-radius:50%;background:var(--s3);flex:none;align-self:center}.visit .s .cap{margin-left:auto;white-space:nowrap}
.edit{display:flex;gap:10px;flex-wrap:wrap}.edit textarea{font:inherit;font-size:16px;color:inherit;background:var(--fill);border:0;border-radius:20px;padding:14px 18px;min-height:190px;width:100%;resize:vertical}.edit label{flex:1 1 110px;font-size:13.5px;color:var(--mu)}.edit label input{width:100%;margin-top:6px;color:var(--tx)}.edit input{font:inherit;font-size:16px;color:inherit;background:var(--fill);border:0;border-radius:99px;padding:11px 20px;min-height:48px;flex:1 1 180px;min-width:0}.btn.pri{background:var(--tx);color:var(--sf)}.btn:disabled{opacity:.4;cursor:default}
.chk{width:26px;height:26px;border-radius:9px;border:2px solid var(--mu);flex:none;display:flex;align-items:center;justify-content:center;color:transparent}.chk .i{width:18px;height:18px;stroke-width:3}.dev[aria-checked=true] .chk{background:var(--ac);border-color:var(--ac);color:#fff}.dev[aria-checked=true]{background:color-mix(in srgb,var(--ac) 14%,transparent)}
.dev .m .cap.wr{white-space:normal}.tagq{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--warn) 22%,transparent)}.tagq.k{background:var(--fill2)}
ul{margin:0;padding-left:20px}li{margin:8px 0}
@container (min-width:700px){.ipm{grid-template-columns:repeat(20,1fr)}.ipc{height:42px}.free{grid-column:auto;border:2px dashed var(--hl);border-radius:20px;min-height:68px;padding:7px 18px}.free::after{display:none}.rng .free{border-color:color-mix(in srgb,var(--s2) 45%,transparent)}}
@container (max-width:520px){ha-card{padding:22px 20px}ha-card:has(>.hd.shut){padding:16px 20px}.chips{margin:0 -20px;padding:3px 20px}.big{font-size:34px}.big small{display:block;margin:2px 0 0;font-size:14px}.flows{gap:20px}.hero{grid-template-columns:1fr;gap:26px}.hero>svg{max-width:210px;margin:0 auto}.hero h2{font-size:28px}.hd .seg{width:100%}.hd .seg button{flex:1;text-align:center;padding:7px 4px}.tgs{gap:10px}.tgs>*{flex-basis:calc(50% - 5px)}.tgs.w>*{flex-basis:100%}.rng{margin:0 -10px;padding:16px 10px}.legend{justify-content:space-between;gap:14px}.tiles{gap:10px}.tiles>*{flex-basis:calc(50% - 5px)}.tile{padding:15px 16px}}
@media (max-width:600px){dialog{width:100vw;max-width:100vw;margin:auto 0 0;border-radius:30px 30px 0 0;padding:26px 22px calc(26px + env(safe-area-inset-bottom))}dialog .hd{top:-26px;margin:-26px -22px 0;padding:26px 22px 18px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;

  /* ───────────── Basisklasse ───────────── */
  const FORM_LABEL = () => ({ title: tt('Titel'), box: tt('FRITZ!Box (leer = automatisch)'), hide_ip: tt('Öffentliche IP-Adresse verbergen'), hours: tt('Zeitraum beim Öffnen'), group_by: tt('Gruppieren nach'), signal_ok: tt('Signal gut ab (dBm)'), signal_weak: tt('Signal schwach unter (dBm)'), short_drop: tt('Als Aussetzer zählen: offline kürzer als (Min.)'), sections: tt('Bereiche'), ignore: tt('Diese Geräte nicht auswerten'), tariff_down: tt('Gebuchter Download'), tariff_up: tt('Gebuchter Upload'), vendor_lookup: tt('Herstellerliste aus dem Internet laden'), dhcp_start: tt('DHCP-Bereich ab (letzte Zahl der IP)'), dhcp_end: tt('DHCP-Bereich bis (letzte Zahl der IP)'), reserved: tt('Weitere reservierte Adressen (IP: Name)') });
  const num_ = (min, max, u) => ({ number: { min, max, mode: 'box', unit_of_measurement: u } });
  const opts = (o, multiple = false) => ({ select: { multiple, mode: 'dropdown', options: Object.entries(o).map(([value, label]) => ({ value, label })) } });
  const THRESH = [{ name: 'signal_ok', selector: num_(-90, -40, 'dBm') }, { name: 'signal_weak', selector: num_(-95, -50, 'dBm') }];
  const JUDGE = () => [...THRESH, { name: 'short_drop', selector: num_(5, 240, tt('Min.')) }, { name: 'ignore', selector: { entity: { multiple: true, filter: { integration: 'fritz', domain: 'device_tracker' } } } }];
  const tile = (l, v, sub = '', c = '') => v == null || v === '' ? '' : `<div class="tile ${c}"><span class="cap">${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;

  /* ───────────── Einklappen: merkt sich der Browser, getrennt je Karte ───────────── */
  const FOLD_KEY = 'fritz-cards-fold';
  let foldSet = new Set(), scope = '';
  try { const l = JSON.parse(localStorage.getItem(FOLD_KEY)); if (Array.isArray(l)) foldSet = new Set(l.filter((x) => typeof x === 'string')); } catch (e) { /* kein Speicher verfügbar */ }
  const isShut = (k) => foldSet.has(scope + k);
  const setShut = (id, v) => { if (v) foldSet.add(id); else foldSet.delete(id); try { localStorage.setItem(FOLD_KEY, JSON.stringify([...foldSet])); } catch (e) { /* kein Speicher verfügbar */ } };
  const foldBtn = (k, label, shut = isShut(k)) => `<button class="fold" data-act="fold" data-v="${esc(k)}" aria-expanded="${!shut}"><span>${label}</span>${icon('chev')}</button>`;
  const tk = (k) => ({ k, t: tt(k) });
  // Abschnitt mit einklappbarem Titel. n ist die Anzahl, die eingeklappt rechts steht
  const sec = ({ k, t }, body, right = '', n = 0) => {
    if (!body) return ''; const shut = isShut(k), cap = shut && n ? nf(n) : right;
    return `<div class="sec ${shut ? 'shut' : ''}" data-k="s-${esc(k)}"><h3>${foldBtn(k, t, shut)}${cap ? `<span class="cap">${cap}</span>` : ''}</h3>${shut ? '' : body}</div>`;
  };
  const kindT = (c) => c.kind === 'wlan' ? tt('WLAN') : c.kind === 'lan' ? 'LAN' : '';

  class Card extends HTMLElement {
    static get form() { return []; }
    static getConfigForm() {
      const h = document.querySelector('home-assistant')?.hass; if (h) hassLang(h);
      return {
        schema: [{ name: 'title', selector: { text: {} } }, { name: 'box', selector: { device: { filter: { integration: 'fritz' }, entity: { domain: 'button', device_class: 'restart' } } } }, ...this.form, ...(this.prototype.vendors ? [{ name: 'vendor_lookup', default: true, selector: { boolean: {} } }] : [])],
        computeLabel: (s) => FORM_LABEL()[s.name],
      };
    }
    static getStubConfig() { return {}; }
    constructor() {
      super(); this.attachShadow({ mode: 'open' });
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card></ha-card><dialog></dialog>`;
      this.root = this.shadowRoot.querySelector('ha-card'); this.dlg = this.shadowRoot.querySelector('dialog');
      this.ui = {}; this.data = null; this.w = 0;
      const hit = (e) => { const el = e.target.closest?.('[data-act]'); if (el && !el.disabled) this.act(el.dataset.act, el.dataset.v, el); };
      this.shadowRoot.addEventListener('click', (e) => { if (e.target === this.dlg) this.dlg.close(); else hit(e); });
      this.shadowRoot.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest?.('g[data-act]')) { e.preventDefault(); hit(e); } });
      this.shadowRoot.addEventListener('input', (e) => { if (e.target.type === 'search') { this.ui.q = e.target.value; this.draw(); } });
      this.dlg.addEventListener('close', () => this.clear());
      this.shadowRoot.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'nm') this.act('rename', this.ui.sheet); });
      this.redraw = () => this.draw();
    }
    setConfig(c) {
      this.cfg = { ...c };
      for (const k of ['signal_ok', 'signal_weak', 'short_drop', 'tariff_down', 'tariff_up']) { const v = this.cfg[k]; if (v == null) continue; if (v === '' || !Number.isFinite(Number(v))) delete this.cfg[k]; else this.cfg[k] = Number(v); }
      this.init?.(); this.data = null; this.err = null; this.loaded = 0; this.busy = false; this.tok = null; this.sig = null; if (this._hass) this.hass = this._hass;
    }
    connectedCallback() {
      this.ro ??= new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== this.w) { this.w = w; this.draw(); } });
      oui.subs.add(this.redraw); this.ro.observe(this.root); this.timer = setInterval(() => { this.draw(); this.maybeLoad(); }, MIN); this.maybeLoad();
    }
    disconnectedCallback() { oui.subs.delete(this.redraw); this.ro?.disconnect(); clearInterval(this.timer); clearTimeout(this.armT); }
    getCardSize() { return 8; }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }
    set hass(h) {
      this._hass = h; if (!this.cfg) return;
      this.classList.toggle('dark', !!h.themes?.darkMode);
      if (hassLang(h)) this.sig = null;
      this.m = discover(h);
      this.box = (this.cfg.box && this.m.nodes.find((n) => n.id === this.cfg.box)) || this.m.nodes[0];
      // Nur neu zeichnen, wenn sich eine FRITZ!-Entität geändert hat
      const sig = [...this.m.nodes, ...this.m.clients].flatMap((x) => x.all.map((e) => h.states[e.id]));
      const reg = this.regD !== h.devices || this.regE !== h.entities; this.regD = h.devices; this.regE = h.entities;
      if (reg && this.cfg.vendor_lookup !== false && this.vendors) loadVendors(this.m.clients.map((c) => h.states[c.r.tracker]?.attributes.mac).filter(Boolean));
      tickBook(h, this.m); tickMesh(h, this.box);
      if (reg || !this.sig || sig.length !== this.sig.length || sig.some((s, i) => s !== this.sig[i])) { this.sig = sig; this.draw(); }
      this.maybeLoad();
    }
    get hass() { return this._hass; }
    clear() { this.ui.sheet = null; this.ui.cell = ''; this.ui.m = ''; }
    get admin() { return this.hass.user?.is_admin !== false; }
    who(c) { return identity(this.hass, c); }
    st(role, node = this.box) { return this.hass.states[node?.r[role]]; }
    every() { return 10 * MIN; }
    clients() { const ig = this.cfg.ignore || []; return clientList(this.hass, this.m).filter((c) => !ig.includes(c.tracker)); }
    insight(hours = 24) { return insight(this.hass, this.clients(), hours, this.cfg.short_drop ?? 30); }
    maybeLoad(force) {
      if (!this.load || !this.isConnected || !this.box || !this._hass || (this.shut && !this.lead)) return;
      if (!force && (this.busy || Date.now() - (this.loaded || 0) < this.every())) return;
      const tok = this.tok = Symbol(); this.busy = true; this.loaded = Date.now();
      this.load().then((d) => { if (tok === this.tok) { this.data = d; this.err = null; } })
        .catch((e) => { if (tok === this.tok) { this.err = e?.message || String(e); this.loaded = Date.now() - this.every() + MIN; } })
        .finally(() => { if (tok === this.tok) { this.busy = false; this.draw(); } });
    }
    get scope() { return `${this.localName}|${this.cfg.title || ''}|${this.cfg.box || ''}|`; }
    get shut() { return foldSet.has(`${this.scope}#`); }
    // Ist die Karte eingeklappt, bleibt nur ihre Kopfzeile stehen
    head(title, right = '', sub = '') {
      const shut = this.shut, h = `<div class="hd ${shut ? 'shut' : ''}"><div><h2>${foldBtn('#', esc(this.cfg.title || title), shut)}</h2>${sub ? `<div class="cap">${sub}</div>` : ''}</div><span class="sp"></span>${shut && right.includes('class="seg"') ? '' : right}</div>`;
      if (shut) this.only = h; return h;
    }
    note(t) { return `<div class="note">${t}</div>`; }
    wait(t = tt('Verlauf wird geladen …')) { return this.err ? this.note(`${tt('Verlauf konnte nicht geladen werden: {0}', esc(this.err))}`) : `<div class="empty">${t}</div>`; }
    failNote() { return this.fail ? this.note(`${tt('Das hat nicht geklappt: {0}', esc(this.fail))}`) : ''; }
    seg(act, cur, o) { return `<div class="seg" role="group">${Object.entries(o).map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(cur) === v}">${l}</button>`).join('')}</div>`; }
    chips(act, cur, list) { return `<div class="chips" role="group">${list.map(([v, l, n]) => `<button class="chip" data-k="${act}-${esc(v)}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(l)}${n != null ? `<span>${n}</span>` : ''}</button>`).join('')}</div>`; }
    armBtn(id, ic, label, ask) { return id ? `<button class="btn ${this.ui.arm === id ? 'arm' : ''}" data-k="${esc(id)}" data-act="press" data-v="${esc(id)}">${icon(ic)}${this.ui.arm === id ? ask : label}</button>` : ''; }
    draw() {
      if (!this._hass || !this.cfg) return;
      let html; this.only = null; scope = this.scope;
      if (!this.box) html = `${this.head('FRITZ!Box')}<div class="empty">${tt('Keine Entitäten der Integration „FRITZ!Box Tools“ gefunden.<br>Prüfe unter Einstellungen → Geräte &amp; Dienste, ob sie eingerichtet ist.')}</div>`;
      else { try { html = this.html(); } catch (e) { console.error('fb-cards', e); html = `<div class="empty">${tt('Fehler beim Zeichnen: {0}', esc(e.message))}</div>`; } }
      this.put(this.root, this.only || html); this.after?.(); scope = 'sheet|';
      const c = this.ui.sheet && this.box && clientList(this.hass, this.m).find((x) => x.key === this.ui.sheet);
const x = c ? this.sheet(c) : this.box && this.modal?.();
      if (x) { this.put(this.dlg, x); if (!this.dlg.open && this.isConnected) this.dlg.showModal(); } else if (this.dlg.open) this.dlg.close();
    }
    put(el, html) { const t = document.createElement('template'); t.innerHTML = html; patch(el, t.content); }
    arm(id) {
      clearTimeout(this.armT);
      if (this.ui.arm === id) { this.ui.arm = null; return true; }
      this.ui.arm = id; this.armT = setTimeout(() => { this.ui.arm = null; this.draw(); }, 4000); return false;
    }
    call(dom, srv, id) { this.fail = null; Promise.resolve(this.hass.callService(dom, srv, { entity_id: id })).catch((e) => { this.fail = e?.message || String(e); this.draw(); }); }
    act(a, v, el) {
      if (a === 'fold') {
        const id = (this.dlg.contains(el) ? 'sheet|' : this.scope) + v, shut = !foldSet.has(id);
        // Mit dem Suchfeld verschwindet auch der Suchbegriff, sonst bliebe unsichtbar gefiltert
        if (shut && (v === '#' ? this.root : el?.closest('.sec'))?.querySelector('input[type=search]')) this.ui.q = '';
        const had = el && this.shadowRoot.activeElement === el, at = this.dlg.contains(el) ? this.dlg : this.root;
        setShut(id, shut); this.ui.arm = null; this.draw();
        if (had) [...at.querySelectorAll('[data-act=fold]')].find((x) => x.dataset.v === v)?.focus({ preventScroll: true });
        this.maybeLoad(); return;
      }
      if (a === 'more') { this.dlg.close(); this.clear(); this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: v } })); }
      else if (a === 'close') this.clear();
      else if (a === 'press') { if (this.arm(v)) this.call('button', 'press', v); }
      else if (a === 'wol') { this.call('button', 'press', v); this.ui.sent = v; }
      else if (a === 'toggle') { const on = this.hass.states[v]?.state === 'on'; if (!on || this.arm(v)) this.call('switch', on ? 'turn_off' : 'turn_on', v); }
      else if (a === 'flip') this.ui[v] = !this.ui[v];
      else if (a === 'range') { this.ui.range = Number(v); this.data = null; this.draw(); this.maybeLoad(true); return; }
      else if (a === 'rename') { const n = this.shadowRoot.querySelector('input[name=nm]')?.value.trim(); this.ws({ type: 'config/device_registry/update', device_id: v, name_by_user: n || null }, 'name'); return; }
      else if (a === 'known') { this.mark(v, 'Bekannt', 'mdi:check-decagram', 'green', 'known'); return; }
      else if (a === 'fixed') { this.mark(v, 'Feste IP', 'mdi:pin', 'teal', 'fixed'); return; }
      else if (a === 'wolon') {
        this.ws({ type: 'config/entity_registry/list' }).then((L) => { if (!L) return null; const e = L.find((x) => x.platform === 'fritz' && x.device_id === v && /_wake_on_lan$/.test(x.unique_id || '')); if (!e) { this.fail = tt('Für dieses Gerät bietet die Integration kein Aufwecken an.'); this.draw(); return null; } return this.ws({ type: 'config/entity_registry/update', entity_id: e.entity_id, disabled_by: null }, 'wol'); }); return;
      }
      else if (a === 'days') { this.ui.days = Number(v); this.loadVisits(); }
      else if (a === 'sheet') { this.ui.sheet = v; this.ui.done = null; this.fail = null; this.ui.days = 7; if (this.cfg.vendor_lookup !== false) loadVendors(clientList(this.hass, this.m).map((c) => c.mac)); this.loadVisits(); this.dlg.scrollTop = 0; if (!this.data?.D) this.insight().then((D) => { this.sheetD = D; this.draw(); }).catch(() => {}); }
      else this.ui[a] = v;
      this.draw();
    }
    async ws(msg, done) { this.fail = null; try { const r = await this.hass.callWS(msg); this.ui.done = done; this.draw(); return r ?? true; } catch (e) { this.fail = e?.message || String(e); this.draw(); return null; } }
    // Die Labels „Bekannt“ und „Feste IP“ liegen in Home Assistant und gelten damit auf allen Geräten und in Automationen
    async mark(key, name, ic, color, done) {
      const d = this.hass.devices?.[key]; if (!d) return;
      const all = await this.ws({ type: 'config/label_registry/list' }); if (!all) return;
      let l = all.find((x) => variants(name).includes(x.name)); if (!l) l = await this.ws({ type: 'config/label_registry/create', name: tt(name), icon: ic, color }); if (!l) return;
      if (name === 'Bekannt') knownLabel = l.label_id; else fixedLabel = l.label_id;
      const cur = d.labels || [];
      await this.ws({ type: 'config/device_registry/update', device_id: key, labels: cur.includes(l.label_id) ? cur.filter((x) => x !== l.label_id) : [...cur, l.label_id] }, done);
    }
    loadVisits() {
      const k = this.ui.sheet, n = this.ui.days || 7, c = clientList(this.hass, this.m).find((x) => x.key === k); this.vis = null; if (!c) return;
      visits(this.hass, c, n).then((d) => ({ d }), (e) => ({ err: e?.message || String(e) })).then((x) => { if (this.ui.sheet === k && (this.ui.days || 7) === n) { this.vis = x; this.draw(); } });
    }
    visitList(c) {
      const x = this.vis, n = this.ui.days || 7, sg = this.seg('days', n, { 1: tt('24 Std.'), 7: tt('7 Tage'), 30: tt('30 Tage') });
      const day = (t) => { const a = new Date(t), d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY); return d === 0 ? tt('Heute') : d === 1 ? tt('Gestern') : a.toLocaleDateString(LOC, { weekday: 'short', day: '2-digit', month: '2-digit' }); };
      const span = (v) => `${v.a <= Date.now() - n * DAY + MIN ? tt('Schon vor') : ''} ${day(v.a)} ${fTime(v.a)} ${v.open ? tt('bis jetzt') : `${tt('bis {0}', day(v.b) === day(v.a) ? '' : day(v.b) + ' ')}${fTime(v.b)}`}`.trim();
      let b;
      if (!x) b = `<div class="empty">${tt('Verlauf wird gelesen …')}</div>`;
      else if (x.err) b = this.note(`${tt('Verlauf konnte nicht geladen werden: {0}', esc(x.err))}`);
      else {
        const d = x.d;
        b = `${d.V.length ? `<div class="tiles" style="margin-bottom:12px">${tile(tt('Online insgesamt'), fDur(d.total), plural(d.V.length + d.more, tt('Verbindung'), tt('Verbindungen')))}${d.ap.length ? tile(tt('Meist verbunden über'), esc(d.ap[0][0]), d.ap.length > 1 ? `${tt('auch {0}', esc(d.ap.slice(1).map((q) => q[0]).join(', ')))}` : '') : ''}</div>${d.V.slice(0, this.ui.allv ? 15 : 5).map((v) => `<div class="visit"><div class="h"><b>${esc(span(v))}</b><span class="cap">${fDur(v.b - v.a)}</span></div>${v.seg.slice().reverse().slice(0, this.ui.allv ? 40 : 6).map((s) => `<div class="s"><i></i><span>${esc(s.ap)}${s.ssid ? ` <span class="cap" style="margin:0">${esc(s.ssid)}</span>` : ''}</span>${v.seg.length > 1 ? `<span class="cap">${tt('ab {0}', new Date(v.a).toDateString() !== new Date(v.b).toDateString() ? `${day(s.a)} ` : '')}${fTime(s.a)}</span>` : ''}</div>`).join('') + (!this.ui.allv && v.seg.length > 6 ? `<div class="cap" style="margin-top:8px">${tt('und {0} frühere Wechsel', v.seg.length - 6)}</div>` : '') || `<div class="cap" style="margin-top:6px">${tt('Zugangspunkt nicht aufgezeichnet')}</div>`}</div>`).join('')}` : `<div class="cap">${d.empty ? tt('Für dieses Gerät ist nichts aufgezeichnet.') : tt('In diesem Zeitraum war das Gerät nie online.')}</div>`}
          ${d.V.length > 5 || d.V.some((v) => v.seg.length > 6) ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="allv">${this.ui.allv ? tt('Weniger anzeigen') : tt('Mehr anzeigen')}</button></div>` : ''}${this.ui.allv && d.more ? `<div class="cap" style="margin-top:12px">${tt('Ältere Verbindungen: {0}. Alle zeigt „Verlauf öffnen“.', d.more)}</div>` : ''}
          ${d.V.some((v) => v.seg.length > 1) ? `<div class="cap" style="margin-top:12px">${tt('Der Zugangspunkt wird stichprobenartig gelesen. Wechselzeiten sind ungefähr, sehr kurze Wechsel können fehlen.')}</div>` : ''}
          ${d.from ? `<div class="cap" style="margin-top:12px">${tt('Die Aufzeichnung beginnt am {0}. Home Assistant hebt den Verlauf normalerweise 10 Tage auf.', fDate(d.from))}</div>` : ''}`;
      }
      return sec(tk('Wann und wo verbunden'), `<div style="margin:-2px 0 14px">${sg}</div>${b}`);
    }
    ident(c) {
      const i = this.who(c), can = this.admin && this.hass.devices?.[c.key];
      return `${sec(tk('Was ist das?'), `<div class="tiles">${tile(tt('Hersteller'), esc(i.maker || (i.random ? tt('Nicht erkennbar') : oui.busy ? tt('Wird geladen …') : tt('Unbekannt'))))}${i.hint ? tile(i.sure ? tt('Modell') : tt('Vermutlich'), esc(i.hint)) : ''}${i.born ? tile(tt('In Home Assistant seit'), fDate(i.born)) : ''}</div>${i.random ? this.note(tt('Das Gerät nutzt eine <b>zufällige MAC-Adresse</b>. Das machen vor allem Smartphones, Tablets und Notebooks. Ein Hersteller lässt sich daraus nicht ableiten, und nach einem Wechsel erscheint es als neues Gerät.')) : ''}
        ${can ? `<div class="edit" style="margin-top:14px"><input name="nm" data-k="nm-${esc(c.key)}" value="${esc(c.name)}" aria-label="${tt('Name in Home Assistant')}" autocomplete="off"><button class="btn" data-act="rename" data-v="${esc(c.key)}">${this.ui.done === 'name' ? tt('Gespeichert') : tt('Umbenennen')}</button><button class="btn" data-act="known" data-v="${esc(c.key)}">${icon(i.marked ? 'ok' : 'user')}${i.marked ? tt('Bekannt') : tt('Als bekannt markieren')}</button></div>` : ''}`, i.known ? tt('bekannt') : i.unclear ? tt('noch nicht zugeordnet') : '')}`;
    }
    toggle(id, name, sub, ic, row = '') {
      const s = this.hass.states[id]?.state, armed = this.ui.arm === id;
      return `<button class="tg ${row} ${armed ? 'arm' : ''}" data-k="t-${esc(id)}" role="switch" aria-checked="${s === 'on'}" data-act="toggle" data-v="${esc(id)}" ${bad(s) ? 'disabled' : ''}>${icon(ic)}<span><b>${esc(name)}</b><span class="cap">${armed ? tt('Zum Ausschalten nochmal tippen') : `${s === 'on' ? tt('An') : s === 'off' ? tt('Aus') : tt('Nicht verfügbar')}${sub ? ` · ${esc(sub)}` : ''}`}</span></span></button>`;
    }
    dev(c, sub, right, left = '') { return `<button class="dev ${c.online ? '' : 'off'}" data-k="d-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}">${left}<span class="m"><b>${esc(c.name)}</b><span class="cap">${esc(sub)}</span></span>${right}</button>`; }
    // Detailfenster für ein Gerät, von mehreren Karten genutzt
    sheet(c) {
      const D = this.data?.D || this.sheetD, h = D?.dev[c.key], a = h && assess(c, h, D.hours / 24, this.cfg), lv = c.online ? sigLevel(c.signal, this.cfg) : null, W = h && D.t1 - D.t0;
      const sp = h ? spark(h.pts, 'k1', 300, 58, -95, -35) : '';
      return `<div class="hd"><div><h2>${esc(c.name)}</h2><div class="cap">${esc([c.online ? tt('Online') : tt('Offline'), kindT(c), c.ap !== UNKNOWN_AP && c.ap].filter(Boolean).join(' · '))}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="${tt('Schließen')}">${icon('x')}</button></div>
      <div class="tiles">${lv ? tile(tt('Signal'), `${nf(c.signal)} dBm`, lv.t) : ''}${c.down != null || c.up != null ? tile(tt('Linkrate'), `↓ ${fRate(c.down)}`, `↑ ${fRate(c.up)}`) : c.maxDown != null ? tile(tt('Linkrate maximal'), fRate(c.maxDown)) : ''}${known(h) ? tile(tt('Heute online'), fDur(h.today)) : ''}${c.band ? tile(tt('Funkband'), esc(c.band), c.chan ? `${tt('Kanal {0}', esc(c.chan))}` : '') : c.port ? tile(tt('LAN-Anschluss'), `LAN ${esc(c.port)}`) : ''}${c.guest ? tile(tt('Netz'), tt('Gastnetz')) : c.vpn ? tile(tt('Netz'), 'VPN') : ''}${!c.online && c.last ? tile(tt('Zuletzt gesehen'), `${tt('vor {0}', fDur(since(c.last)))}`) : ''}${a ? tile(tt('Bewertung'), `${tt('{0} von 100', a.score)}`, a.why.length ? '' : a.blind ? tt('Signal nicht gemessen') : tt('keine Auffälligkeiten')) : ''}</div>
      ${this.ident(c)}${this.visitList(c)}
      ${known(h) ? sec({ k: 'Letzte 24 Stunden', t: D.hours <= 24 ? tt('Letzte 24 Stunden') : tt('Letzte {0} Tage', D.hours / 24) }, `<div class="tl ${c.kind}">${h.rows.map((r, i) => r.s !== 'home' ? '' : `<i style="left:${((r.t - D.t0) / W * 100).toFixed(2)}%;width:${(((h.rows[i + 1]?.t ?? D.t1) - r.t) / W * 100).toFixed(2)}%"></i>`).join('')}</div><div class="hx"><span>${fDate(D.t0)}</span><span>${tt('jetzt')}</span></div>`, `${tt('{0} % der Zeit', nf(h.share))}`) : ''}
      ${sp ? sec(tk('Signalverlauf'), `<div class="k1">${sp}</div>`, `${tt('{0} bis {1} dBm', nf(h.min), nf(h.max))}`) : ''}
      ${h?.drops.length ? sec(tk('Aussetzer#T'), `<div class="feed">${h.drops.slice(-4).reverse().map((d) => `<div class="ev warn"><span>${fDate(d.t)}</span><span class="cap">${fDur(d.dur)}</span></div>`).join('')}</div>`, h.drops.length > 4 ? `${tt('{0} insgesamt', h.drops.length)}` : '') : ''}
      ${a?.tips.length ? sec(tk('Was hilft'), `<ul>${a.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`) : ''}
      ${sec(tk('Netzwerk'), `<div class="tiles">${tile(tt('IP-Adresse'), esc(c.ip), '', 'sm')}${tile(tt('WLAN-Name'), esc(c.ssid), '', 'sm')}${tile(tt('MAC-Adresse'), esc(c.mac), '', 'sm mac')}${tile(tt('Hostname'), esc(c.host), '', 'sm')}</div>${this.admin && c.ip && this.hass.devices?.[c.key] ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="fixed" data-v="${esc(c.key)}">${icon('pin')}${isFixed(this.hass, c.key) ? tt('Feste IP, Markierung entfernen') : tt('Als feste IP markieren')}</button></div>` : ''}`)}
      ${c.r.internet_access ? `<div class="sec">${this.toggle(c.r.internet_access, tt('Internetzugang'), '', 'globe', 'rw')}</div>` : ''}
      <div class="btns"><button class="btn" data-act="more" data-v="${esc(c.r.signal_strength || c.tracker)}">${icon('chart')}${tt('Verlauf öffnen')}</button>${c.r.wake_on_lan ? `<button class="btn" data-act="wol" data-v="${esc(c.r.wake_on_lan)}">${icon('power')}${this.ui.sent === c.r.wake_on_lan ? tt('Wecksignal gesendet') : tt('Aufwecken')}</button>` : this.admin && c.kind !== 'wlan' && c.mac ? `<button class="btn" data-act="wolon" data-v="${esc(c.key)}">${icon('power')}${this.ui.done === 'wol' ? tt('Taste erscheint in etwa 30 Sekunden') : tt('Aufwecken einrichten')}</button>` : ''}</div>${this.failNote()}`;
    }
    // Befunde zu Anschluss und Zugangspunkten
    findings(D, line, X) {
      const F = [], add = (l, t, d) => F.push({ l, t, d }), ev = line.ev.filter((e) => !e.auto);
      if (this.st('is_connected')?.state === 'off') add('crit', tt('Das Internet ist getrennt'), tt('Prüfe Störungsmeldungen deines Anbieters und die Ereignisse in der FRITZ!Box.'));
      if (ev.length > 3) add(ev.length > 14 ? 'crit' : 'warn', `${tt('{0} ungeplante Neuverbindungen in 7 Tagen', nf(ev.length))}`, tt('Üblich ist höchstens eine pro Tag, und dann immer zur gleichen Zeit. Die Karte „Leitung“ zeigt die Zeitpunkte.'));
      const nm = [num(this.st('link_noise_margin_received')), num(this.st('link_noise_margin_sent'))].filter((v) => v != null), lo = Math.min(...nm);
      if (nm.length && lo < 6) add(lo < 4 ? 'crit' : 'warn', `${tt('Störabstand der Leitung nur {0} dB', nf(lo, 1))}`, tt('Unter 6 dB steigt das Risiko für Abbrüche. Prüfe TAE-Dose und Kabel, danach sprich den Anbieter an.'));
      if (D.net.length) { const l = D.net[D.net.length - 1]; add('warn', `${tt('{0} mit vielen Geräten zugleich', plural(D.net.length, tt('Ausfall'), tt('Ausfälle')))}`, `${tt('Zuletzt {0} mit {1} Geräten. Das passt zu Neustart, Kanalwechsel oder einem Problem am Zugangspunkt. Einzelnen Geräten wird das nicht angerechnet.', fDate(l.t), l.n)}`); }
      apStats(X, this.cfg).filter((p) => p.weak >= 2 && p.weak / p.sn >= 0.3).forEach((p) => add('warn', `${tt('{0}: {1} von {2} WLAN-Geräten mit schwachem Signal', p.ap, p.weak, p.sn)}`, tt('Der Zugangspunkt steht ungünstig, oder die Geräte hängen am falschen. Ändere den Standort oder ergänze einen Repeater.')));
      Object.entries(mesh.v?.up || {}).forEach(([n, u]) => { if (u.sig != null && u.sig < (this.cfg.signal_weak ?? -75)) add('crit', `${tt('{0} ist schwach angebunden ({1} dBm)', n, nf(u.sig))}`, `${tt('Alle Geräte an diesem Repeater werden dadurch langsamer. Stell ihn näher an {0} oder verbinde ihn per LAN-Kabel.', u.to)}`); });
      const pk = peakHour(X); if (pk.clear) add('warn', `${tt('Aussetzer häufen sich zwischen {0} und {1} Uhr', pk.best, (pk.best + 2) % 24)}`, `${tt('{0} von {1} liegen in diesem Zeitfenster. Das spricht für etwas Regelmäßiges wie Zeitschaltung, Backup oder automatische Kanalwahl.', pk.val, pk.sum)}`);
      return F;
    }
    fd(F) { return F.map((f) => `<div class="fd">${icon({ crit: 'bad', warn: 'warn', good: 'ok' }[f.l], 'c-' + f.l)}<div><b>${esc(f.t)}</b><span class="cap">${esc(f.d)}</span></div></div>`).join(''); }
  }

  /* ───────────── Texte: Deutsch (Schlüssel), Englisch, Niederländisch, Französisch, Italienisch, Spanisch, Polnisch ───────────── */
  // „a^b“ trennt im Polnischen die Mehrzahlformen für 2–4 und ab 5. „#1“ ist die Einzahl, „#T“ die Form als Überschrift
  const MSG = [
    ['unter 1 Min.', 'under 1 min', 'minder dan 1 min.', 'moins de 1 min', 'meno di 1 min', 'menos de 1 min', 'poniżej 1 min'],
    ['{0} Min.', '{0} min', '{0} min.', '{0} min', '{0} min', '{0} min', '{0} min'],
    ['{0} Std. {1} Min.', '{0} h {1} min', '{0} u {1} min.', '{0} h {1} min', '{0} h {1} min', '{0} h {1} min', '{0} godz. {1} min'],
    ['{0} {1} {2} Std.', '{0} {1} {2} h', '{0} {1} {2} u', '{0} {1} {2} h', '{0} {1} {2} h', '{0} {1} {2} h', '{0} {1} {2} godz.'],
    ['Tag', 'day', 'dag', 'jour', 'giorno', 'día', 'dzień'],
    ['Tage', 'days', 'dagen', 'jours', 'giorni', 'días', 'dni'],
    ['sehr gut', 'very good', 'zeer goed', 'très bon', 'ottimo', 'muy buena', 'bardzo dobry'],
    ['gut', 'good', 'goed', 'bon', 'buono', 'buena', 'dobry'],
    ['mittel', 'fair', 'matig', 'moyen', 'medio', 'media', 'średni'],
    ['schwach', 'weak', 'zwak', 'faible', 'debole', 'débil', 'słaby'],
    ['Signal {0}', 'Signal {0}', 'Signaal {0}', 'Signal {0}', 'Segnale {0}', 'Señal {0}', 'Sygnał {0}'],
    ['Verlauf {0} in Mbit/s', 'History of {0} in Mbit/s', 'Verloop van {0} in Mbit/s', 'Historique {0} en Mbit/s', 'Andamento {0} in Mbit/s', 'Historial de {0} en Mbit/s', 'Przebieg: {0} w Mbit/s'],
    [' und ', ' and ', ' en ', ' et ', ' e ', ' y ', ' i '],
    ['Schwaches Signal', 'Weak signal', 'Zwak signaal', 'Signal faible', 'Segnale debole', 'Señal débil', 'Słaby sygnał'],
    ['Mittleres Signal', 'Fair signal', 'Matig signaal', 'Signal moyen', 'Segnale medio', 'Señal media', 'Średni sygnał'],
    ['Signal schwankt', 'Signal fluctuates', 'Signaal schommelt', 'Signal instable', 'Segnale instabile', 'Señal inestable', 'Sygnał się waha'],
    ['Aussetzer', 'dropouts', 'onderbrekingen', 'coupures', 'interruzioni', 'cortes', 'przerwy^przerw'],
    ['Niedrige Linkrate', 'Low link rate', 'Lage linksnelheid', 'Débit de liaison faible', 'Velocità di collegamento bassa', 'Velocidad de enlace baja', 'Niska prędkość łącza'],
    ['Bring das Gerät näher an einen Zugangspunkt oder stell einen Repeater auf halber Strecke auf.', 'Move the device closer to an access point, or place a repeater halfway in between.', 'Zet het apparaat dichter bij een toegangspunt of plaats halverwege een repeater.', 'Rapprochez l\'appareil d\'un point d\'accès ou installez un répéteur à mi-chemin.', 'Avvicina il dispositivo a un punto di accesso o metti un ripetitore a metà strada.', 'Acerca el dispositivo a un punto de acceso o coloca un repetidor a medio camino.', 'Przysuń urządzenie do punktu dostępowego albo ustaw repeater w połowie drogi.'],
    ['Prüfe, ob es am nächstgelegenen Zugangspunkt hängt. WLAN am Gerät aus- und wieder einschalten erzwingt eine neue Wahl.', 'Check whether it uses the nearest access point. Turning Wi-Fi on the device off and on again forces a new choice.', 'Controleer of het met het dichtstbijzijnde toegangspunt verbonden is. Wifi op het apparaat uit- en weer inschakelen dwingt een nieuwe keuze af.', 'Vérifiez qu\'il est relié au point d\'accès le plus proche. Couper puis réactiver le Wi-Fi de l\'appareil force un nouveau choix.', 'Controlla che sia collegato al punto di accesso più vicino. Disattivare e riattivare il Wi-Fi del dispositivo forza una nuova scelta.', 'Comprueba que use el punto de acceso más cercano. Apagar y encender el wifi del dispositivo fuerza una nueva elección.', 'Sprawdź, czy korzysta z najbliższego punktu dostępowego. Wyłączenie i włączenie Wi-Fi w urządzeniu wymusza ponowny wybór.'],
    ['Das Gerät funkt gerade mit {0}. Auf 2,4 GHz reicht das Signal weiter und kommt besser durch Wände.', 'The device is currently using {0}. On 2.4 GHz the signal reaches further and passes through walls better.', 'Het apparaat gebruikt nu {0}. Op 2,4 GHz reikt het signaal verder en komt het beter door muren.', 'L\'appareil utilise actuellement {0}. En 2,4 GHz, le signal porte plus loin et traverse mieux les murs.', 'Il dispositivo usa ora {0}. A 2,4 GHz il segnale arriva più lontano e attraversa meglio i muri.', 'El dispositivo usa ahora {0}. En 2,4 GHz la señal llega más lejos y atraviesa mejor las paredes.', 'Urządzenie używa teraz {0}. Na 2,4 GHz sygnał sięga dalej i lepiej przechodzi przez ściany.'],
    ['Tausche Netzwerkkabel und Port.', 'Try a different network cable and port.', 'Probeer een andere netwerkkabel en poort.', 'Essayez un autre câble réseau et un autre port.', 'Prova un altro cavo di rete e un\'altra porta.', 'Prueba con otro cable de red y otro puerto.', 'Wypróbuj inny kabel sieciowy i inny port.'],
    ['Stell den LAN-Port der FRITZ!Box von „Green Mode“ auf „Power Mode“.', 'Switch the FRITZ!Box LAN port from “Green Mode” to “Power Mode”.', 'Zet de LAN-poort van de FRITZ!Box van "Green Mode" op "Power Mode".', 'Passez le port LAN de la FRITZ!Box de « Green Mode » à « Power Mode ».', 'Imposta la porta LAN del FRITZ!Box da "Green Mode" a "Power Mode".', 'Cambia el puerto LAN de la FRITZ!Box de «Green Mode» a «Power Mode».', 'Przełącz port LAN w FRITZ!Box z „Green Mode” na „Power Mode”.'],
    ['Prüfe den Energiesparmodus der Netzwerkkarte.', 'Check the power-saving mode of the network adapter.', 'Controleer de energiebesparing van de netwerkkaart.', 'Vérifiez le mode d\'économie d\'énergie de la carte réseau.', 'Controlla il risparmio energetico della scheda di rete.', 'Revisa el modo de ahorro de energía de la tarjeta de red.', 'Sprawdź tryb oszczędzania energii karty sieciowej.'],
    ['Häufige Ursachen sind Energiesparmodus, ein schwaches Netzteil oder alte Firmware des Geräts.', 'Common causes are power saving, a weak power supply or outdated firmware on the device.', 'Veelvoorkomende oorzaken zijn energiebesparing, een zwakke voeding of verouderde firmware van het apparaat.', 'Causes fréquentes : économie d\'énergie, alimentation trop faible ou micrologiciel obsolète de l\'appareil.', 'Cause frequenti: risparmio energetico, alimentatore debole o firmware obsoleto del dispositivo.', 'Causas frecuentes: ahorro de energía, fuente de alimentación débil o firmware antiguo del dispositivo.', 'Częste przyczyny to oszczędzanie energii, słaby zasilacz lub stare oprogramowanie urządzenia.'],
    ['Den Abmeldegrund zeigt die FRITZ!Box unter System → Ereignisse → WLAN.', 'The FRITZ!Box shows the reason under System → Event Log → Wireless.', 'De reden staat in de FRITZ!Box onder Systeem → Gebeurtenissen → Wifi.', 'La FRITZ!Box indique la raison sous Système → Événements → Wi-Fi.', 'Il FRITZ!Box mostra il motivo in Sistema → Eventi → Wi-Fi.', 'La FRITZ!Box muestra el motivo en Sistema → Eventos → Wi-Fi.', 'Powód podaje FRITZ!Box w menu System → Zdarzenia → Wi-Fi.'],
    ['Prüfe in der FRITZ!Box unter WLAN → Funkkanal die Belegung und lass den Kanal automatisch setzen.', 'Check channel usage in the FRITZ!Box under Wireless → Radio Channel and let it pick the channel automatically.', 'Controleer in de FRITZ!Box onder Wifi → Radiokanaal de bezetting en laat het kanaal automatisch kiezen.', 'Vérifiez l\'occupation dans la FRITZ!Box sous Wi-Fi → Canal radio et laissez-la choisir le canal automatiquement.', 'Controlla l\'occupazione nel FRITZ!Box in Wi-Fi → Canale radio e lascia scegliere il canale in automatico.', 'Revisa la ocupación en la FRITZ!Box en Wi-Fi → Canal de radio y deja que elija el canal automáticamente.', 'Sprawdź zajętość w FRITZ!Box w menu Wi-Fi → Kanał radiowy i ustaw automatyczny wybór kanału.'],
    ['Die LAN-Verbindung läuft mit höchstens 100 Mbit/s. Kann das Gerät mehr, liegt es oft am Kabel oder am Port.', 'The LAN connection runs at 100 Mbit/s at most. If the device supports more, the cable or port is often to blame.', 'De LAN-verbinding haalt hoogstens 100 Mbit/s. Kan het apparaat meer, dan ligt het vaak aan de kabel of de poort.', 'La liaison LAN plafonne à 100 Mbit/s. Si l\'appareil peut faire mieux, le câble ou le port est souvent en cause.', 'La connessione LAN arriva al massimo a 100 Mbit/s. Se il dispositivo può fare di più, spesso dipende dal cavo o dalla porta.', 'La conexión LAN llega como máximo a 100 Mbit/s. Si el dispositivo admite más, suele deberse al cable o al puerto.', 'Połączenie LAN działa z prędkością do 100 Mbit/s. Jeśli urządzenie obsługuje więcej, winny jest często kabel lub port.'],
    ['Mac', 'Mac', 'Mac', 'Mac', 'Mac', 'Mac', 'Mac'],
    ['Apple TV', 'Apple TV', 'Apple TV', 'Apple TV', 'Apple TV', 'Apple TV', 'Apple TV'],
    ['Shelly-Schaltgerät', 'Shelly switch', 'Shelly-schakelaar', 'Interrupteur Shelly', 'Interruttore Shelly', 'Interruptor Shelly', 'Przełącznik Shelly'],
    ['Smart-Home-Gerät', 'smart home device', 'smarthome-apparaat', 'appareil domotique', 'dispositivo smart home', 'dispositivo domótico', 'urządzenie smart home'],
    ['Smart-Home-Gerät (Tuya)', 'smart home device (Tuya)', 'smarthome-apparaat (Tuya)', 'appareil domotique (Tuya)', 'dispositivo smart home (Tuya)', 'dispositivo domótico (Tuya)', 'urządzenie smart home (Tuya)'],
    ['Amazon-Gerät, etwa Echo oder Fire TV', 'Amazon device such as Echo or Fire TV', 'Amazon-apparaat, zoals Echo of Fire TV', 'appareil Amazon, p. ex. Echo ou Fire TV', 'dispositivo Amazon, ad es. Echo o Fire TV', 'dispositivo Amazon, p. ej. Echo o Fire TV', 'urządzenie Amazon, np. Echo lub Fire TV'],
    ['Google-Lautsprecher oder Chromecast', 'Google speaker or Chromecast', 'Google-speaker of Chromecast', 'enceinte Google ou Chromecast', 'altoparlante Google o Chromecast', 'altavoz Google o Chromecast', 'głośnik Google lub Chromecast'],
    ['Sonos-Lautsprecher', 'Sonos speaker', 'Sonos-speaker', 'enceinte Sonos', 'altoparlante Sonos', 'altavoz Sonos', 'głośnik Sonos'],
    ['Spielkonsole', 'game console', 'spelconsole', 'console de jeux', 'console di gioco', 'consola de juegos', 'konsola do gier'],
    ['Raspberry Pi', 'Raspberry Pi', 'Raspberry Pi', 'Raspberry Pi', 'Raspberry Pi', 'Raspberry Pi', 'Raspberry Pi'],
    ['Drucker', 'printer', 'printer', 'imprimante', 'stampante', 'impresora', 'drukarka'],
    ['Fernseher', 'TV', 'tv', 'téléviseur', 'televisore', 'televisor', 'telewizor'],
    ['Saugroboter', 'robot vacuum', 'robotstofzuiger', 'robot aspirateur', 'robot aspirapolvere', 'robot aspirador', 'robot sprzątający'],
    ['Kamera', 'camera', 'camera', 'caméra', 'telecamera', 'cámara', 'kamera'],
    ['Virtuelle Maschine', 'virtual machine', 'virtuele machine', 'machine virtuelle', 'macchina virtuale', 'máquina virtual', 'maszyna wirtualna'],
    ['Windows-PC', 'Windows PC', 'Windows-pc', 'PC Windows', 'PC Windows', 'PC con Windows', 'komputer z Windows'],
    ['Android-Gerät', 'Android device', 'Android-apparaat', 'appareil Android', 'dispositivo Android', 'dispositivo Android', 'urządzenie z Androidem'],
    ['Smart-Home-Gerät (ESP-Chip)', 'smart home device (ESP chip)', 'smarthome-apparaat (ESP-chip)', 'appareil domotique (puce ESP)', 'dispositivo smart home (chip ESP)', 'dispositivo domótico (chip ESP)', 'urządzenie smart home (układ ESP)'],
    ['Hue-Beleuchtung', 'Hue lighting', 'Hue-verlichting', 'éclairage Hue', 'illuminazione Hue', 'iluminación Hue', 'oświetlenie Hue'],
    ['Smartphone, Tablet oder Notebook', 'smartphone, tablet or laptop', 'smartphone, tablet of laptop', 'smartphone, tablette ou ordinateur portable', 'smartphone, tablet o portatile', 'móvil, tableta o portátil', 'smartfon, tablet lub laptop'],
    ['Zufällige MAC-Adresse', 'Random MAC address', 'Willekeurig MAC-adres', 'Adresse MAC aléatoire', 'Indirizzo MAC casuale', 'Dirección MAC aleatoria', 'Losowy adres MAC'],
    ['Hersteller unbekannt', 'Unknown manufacturer', 'Fabrikant onbekend', 'Fabricant inconnu', 'Produttore sconosciuto', 'Fabricante desconocido', 'Nieznany producent'],
    ['vermutlich {0}', 'probably {0}', 'vermoedelijk {0}', 'probablement {0}', 'probabilmente {0}', 'probablemente {0}', 'prawdopodobnie {0}'],
    ['kritisch', 'critical', 'kritiek', 'critique', 'critico', 'crítico', 'krytyczny'],
    ['knapp', 'marginal', 'krap', 'juste', 'al limite', 'justo', 'na granicy'],
    ['normal', 'normal', 'normaal', 'normal', 'normale', 'normal', 'w normie'],
    ['hoch', 'high', 'hoog', 'élevé', 'alta', 'alta', 'wysokie'],
    ['erhöht', 'elevated', 'verhoogd', 'accru', 'elevata', 'elevada', 'podwyższone'],
    ['Titel', 'Title', 'Titel', 'Titre', 'Titolo', 'Título', 'Tytuł'],
    ['Öffentliche IP-Adresse verbergen', 'Hide public IP address', 'Openbaar IP-adres verbergen', 'Masquer l\'adresse IP publique', 'Nascondi l\'indirizzo IP pubblico', 'Ocultar la IP pública', 'Ukryj publiczny adres IP'],
    ['Zeitraum beim Öffnen', 'Time range when opened', 'Periode bij openen', 'Période à l\'ouverture', 'Periodo all\'apertura', 'Periodo al abrir', 'Zakres czasu po otwarciu'],
    ['Gruppieren nach', 'Group by', 'Groeperen op', 'Regrouper par', 'Raggruppa per', 'Agrupar por', 'Grupuj według'],
    ['Signal gut ab (dBm)', 'Signal good from (dBm)', 'Signaal goed vanaf (dBm)', 'Signal bon à partir de (dBm)', 'Segnale buono da (dBm)', 'Señal buena desde (dBm)', 'Sygnał dobry od (dBm)'],
    ['Signal schwach unter (dBm)', 'Signal weak below (dBm)', 'Signaal zwak onder (dBm)', 'Signal faible en dessous de (dBm)', 'Segnale debole sotto (dBm)', 'Señal débil por debajo de (dBm)', 'Sygnał słaby poniżej (dBm)'],
    ['Als Aussetzer zählen: offline kürzer als (Min.)', 'Count as dropout: offline for less than (min)', 'Telt als onderbreking: korter offline dan (min.)', 'Compter comme coupure : hors ligne moins de (min)', 'Conta come interruzione: offline per meno di (min)', 'Contar como corte: desconectado menos de (min)', 'Licz jako przerwę: offline krócej niż (min)'],
    ['Bereiche', 'Sections', 'Onderdelen', 'Sections', 'Sezioni', 'Secciones', 'Sekcje'],
    ['Diese Geräte nicht auswerten', 'Leave out these devices', 'Deze apparaten niet meetellen', 'Ne pas évaluer ces appareils', 'Non valutare questi dispositivi', 'No evaluar estos dispositivos', 'Pomiń te urządzenia'],
    ['Gebuchter Download', 'Subscribed download speed', 'Afgesproken downloadsnelheid', 'Débit descendant souscrit', 'Download da contratto', 'Bajada contratada', 'Pobieranie według umowy'],
    ['Gebuchter Upload', 'Subscribed upload speed', 'Afgesproken uploadsnelheid', 'Débit montant souscrit', 'Upload da contratto', 'Subida contratada', 'Wysyłanie według umowy'],
    ['Herstellerliste aus dem Internet laden', 'Load manufacturer list from the internet', 'Fabrikantenlijst van internet laden', 'Charger la liste des fabricants depuis Internet', 'Carica l\'elenco dei produttori da Internet', 'Cargar la lista de fabricantes desde Internet', 'Pobierz listę producentów z internetu'],
    ['DHCP-Bereich ab (letzte Zahl der IP)', 'DHCP range from (last number of the IP)', 'DHCP-bereik vanaf (laatste getal van het IP)', 'Plage DHCP de (dernier nombre de l\'IP)', 'Intervallo DHCP da (ultimo numero dell\'IP)', 'Rango DHCP desde (último número de la IP)', 'Zakres DHCP od (ostatnia liczba IP)'],
    ['DHCP-Bereich bis (letzte Zahl der IP)', 'DHCP range to (last number of the IP)', 'DHCP-bereik tot (laatste getal van het IP)', 'Plage DHCP à (dernier nombre de l\'IP)', 'Intervallo DHCP a (ultimo numero dell\'IP)', 'Rango DHCP hasta (último número de la IP)', 'Zakres DHCP do (ostatnia liczba IP)'],
    ['Weitere reservierte Adressen (IP: Name)', 'More reserved addresses (IP: name)', 'Meer gereserveerde adressen (IP: naam)', 'Autres adresses réservées (IP : nom)', 'Altri indirizzi riservati (IP: nome)', 'Más direcciones reservadas (IP: nombre)', 'Inne zarezerwowane adresy (IP: nazwa)'],
    ['Min.', 'min', 'min.', 'min', 'min', 'min', 'min'],
    ['Verlauf wird geladen …', 'Loading history …', 'Geschiedenis laden …', 'Chargement de l\'historique …', 'Caricamento della cronologia …', 'Cargando el historial …', 'Wczytywanie historii …'],
    ['Verlauf konnte nicht geladen werden: {0}', 'Could not load history: {0}', 'Geschiedenis kon niet worden geladen: {0}', 'Impossible de charger l\'historique : {0}', 'Impossibile caricare la cronologia: {0}', 'No se pudo cargar el historial: {0}', 'Nie udało się wczytać historii: {0}'],
    ['Das hat nicht geklappt: {0}', 'That did not work: {0}', 'Dat is niet gelukt: {0}', 'Cela n\'a pas fonctionné : {0}', 'Non ha funzionato: {0}', 'No ha funcionado: {0}', 'To się nie udało: {0}'],
    ['Keine Entitäten der Integration „FRITZ!Box Tools“ gefunden.<br>Prüfe unter Einstellungen → Geräte &amp; Dienste, ob sie eingerichtet ist.', 'No entities of the “FRITZ!Box Tools” integration found.<br>Check under Settings → Devices &amp; services whether it is set up.', 'Geen entiteiten van de integratie "FRITZ!Box Tools" gevonden.<br>Controleer onder Instellingen → Apparaten &amp; diensten of deze is ingesteld.', 'Aucune entité de l\'intégration « FRITZ!Box Tools » trouvée.<br>Vérifiez sous Paramètres → Appareils et services qu\'elle est configurée.', 'Nessuna entità dell\'integrazione "FRITZ!Box Tools" trovata.<br>Controlla in Impostazioni → Dispositivi e servizi che sia configurata.', 'No se han encontrado entidades de la integración «FRITZ!Box Tools».<br>Comprueba en Ajustes → Dispositivos y servicios que esté configurada.', 'Nie znaleziono encji integracji „FRITZ!Box Tools”.<br>Sprawdź w Ustawienia → Urządzenia i usługi, czy jest skonfigurowana.'],
    ['Fehler beim Zeichnen: {0}', 'Error while drawing: {0}', 'Fout bij het tekenen: {0}', 'Erreur d\'affichage : {0}', 'Errore di visualizzazione: {0}', 'Error al dibujar: {0}', 'Błąd wyświetlania: {0}'],
    ['Für dieses Gerät bietet die Integration kein Aufwecken an.', 'The integration does not offer wake-up for this device.', 'De integratie biedt voor dit apparaat geen wekfunctie.', 'L\'intégration ne propose pas de réveil pour cet appareil.', 'L\'integrazione non offre la riattivazione per questo dispositivo.', 'La integración no permite despertar este dispositivo.', 'Integracja nie oferuje wybudzania tego urządzenia.'],
    ['24 Std.', '24 h', '24 u', '24 h', '24 h', '24 h', '24 godz.'],
    ['7 Tage', '7 days', '7 dagen', '7 jours', '7 giorni', '7 días', '7 dni'],
    ['30 Tage', '30 days', '30 dagen', '30 jours', '30 giorni', '30 días', '30 dni'],
    ['Heute', 'Today', 'Vandaag', 'Aujourd\'hui', 'Oggi', 'Hoy', 'Dziś'],
    ['Gestern', 'Yesterday', 'Gisteren', 'Hier', 'Ieri', 'Ayer', 'Wczoraj'],
    ['Schon vor', 'Before', 'Al vóór', 'Avant', 'Già prima di', 'Desde antes de', 'Już przed'],
    ['bis jetzt', 'until now', 'tot nu', 'jusqu\'à maintenant', 'fino a ora', 'hasta ahora', 'do teraz'],
    ['bis {0}', 'to {0}', 'tot {0}', 'à {0}', 'a {0}', 'a {0}', 'do {0}'],
    ['Verlauf wird gelesen …', 'Reading history …', 'Geschiedenis lezen …', 'Lecture de l\'historique …', 'Lettura della cronologia …', 'Leyendo el historial …', 'Odczytywanie historii …'],
    ['Online insgesamt', 'Total time online', 'Totaal online', 'Temps total en ligne', 'Tempo totale online', 'Tiempo total conectado', 'Łącznie online'],
    ['Verbindung', 'connection', 'verbinding', 'connexion', 'connessione', 'conexión', 'połączenie'],
    ['Verbindungen', 'connections', 'verbindingen', 'connexions', 'connessioni', 'conexiones', 'połączenia^połączeń'],
    ['Meist verbunden über', 'Mostly connected via', 'Meestal verbonden via', 'Le plus souvent via', 'Collegato soprattutto tramite', 'Conectado sobre todo por', 'Najczęściej połączone przez'],
    ['auch {0}', 'also {0}', 'ook {0}', 'aussi {0}', 'anche {0}', 'también {0}', 'także {0}'],
    ['ab {0}', 'from {0}', 'vanaf {0}', 'dès {0}', 'dalle {0}', 'desde {0}', 'od {0}'],
    ['und {0} frühere Wechsel', 'and {0} earlier changes', 'en {0} eerdere wissels', 'et {0} changements antérieurs', 'e {0} cambi precedenti', 'y {0} cambios anteriores', 'i wcześniejsze zmiany: {0}'],
    ['Zugangspunkt nicht aufgezeichnet', 'Access point not recorded', 'Toegangspunt niet vastgelegd', 'Point d\'accès non enregistré', 'Punto di accesso non registrato', 'Punto de acceso no registrado', 'Punkt dostępowy nie został zapisany'],
    ['Für dieses Gerät ist nichts aufgezeichnet.', 'Nothing has been recorded for this device.', 'Voor dit apparaat is niets vastgelegd.', 'Rien n\'est enregistré pour cet appareil.', 'Per questo dispositivo non è registrato nulla.', 'No hay nada registrado para este dispositivo.', 'Dla tego urządzenia nic nie zapisano.'],
    ['In diesem Zeitraum war das Gerät nie online.', 'The device was never online in this period.', 'In deze periode was het apparaat nooit online.', 'L\'appareil n\'a jamais été en ligne sur cette période.', 'In questo periodo il dispositivo non è mai stato online.', 'El dispositivo no ha estado conectado en este periodo.', 'W tym okresie urządzenie nie było online.'],
    ['Weniger anzeigen', 'Show less', 'Minder tonen', 'Afficher moins', 'Mostra meno', 'Mostrar menos', 'Pokaż mniej'],
    ['Mehr anzeigen', 'Show more', 'Meer tonen', 'Afficher plus', 'Mostra altro', 'Mostrar más', 'Pokaż więcej'],
    ['Ältere Verbindungen: {0}. Alle zeigt „Verlauf öffnen“.', 'Older connections: {0}. “Open history” shows them all.', 'Oudere verbindingen: {0}. "Geschiedenis openen" toont ze allemaal.', 'Connexions plus anciennes : {0}. « Ouvrir l\'historique » les affiche toutes.', 'Connessioni precedenti: {0}. "Apri cronologia" le mostra tutte.', 'Conexiones anteriores: {0}. «Abrir historial» las muestra todas.', 'Starsze połączenia: {0}. Wszystkie pokazuje „Otwórz historię”.'],
    ['Der Zugangspunkt wird stichprobenartig gelesen. Wechselzeiten sind ungefähr, sehr kurze Wechsel können fehlen.', 'The access point is sampled. Change times are approximate, and very short changes may be missing.', 'Het toegangspunt wordt steekproefsgewijs gelezen. Wisseltijden zijn bij benadering, heel korte wissels kunnen ontbreken.', 'Le point d\'accès est relevé par échantillonnage. Les heures de changement sont approximatives et les très brefs passages peuvent manquer.', 'Il punto di accesso è rilevato a campione. Gli orari dei cambi sono approssimativi e quelli molto brevi possono mancare.', 'El punto de acceso se lee por muestreo. Las horas de cambio son aproximadas y pueden faltar cambios muy breves.', 'Punkt dostępowy odczytywany jest wyrywkowo. Czasy zmian są przybliżone, a bardzo krótkich może brakować.'],
    ['Die Aufzeichnung beginnt am {0}. Home Assistant hebt den Verlauf normalerweise 10 Tage auf.', 'Recording starts on {0}. Home Assistant normally keeps history for 10 days.', 'De registratie begint op {0}. Home Assistant bewaart de geschiedenis normaal 10 dagen.', 'L\'enregistrement commence le {0}. Home Assistant conserve normalement l\'historique 10 jours.', 'La registrazione inizia il {0}. Home Assistant conserva di norma la cronologia per 10 giorni.', 'El registro empieza el {0}. Home Assistant suele guardar el historial 10 días.', 'Zapis zaczyna się {0}. Home Assistant przechowuje historię zwykle przez 10 dni.'],
    ['Wann und wo verbunden', 'When and where connected', 'Wanneer en waar verbonden', 'Quand et où connecté', 'Quando e dove collegato', 'Cuándo y dónde conectado', 'Kiedy i gdzie połączone'],
    ['Was ist das?', 'What is this?', 'Wat is dit?', 'Qu\'est-ce que c\'est ?', 'Che cos\'è?', '¿Qué es?', 'Co to jest?'],
    ['Hersteller', 'Manufacturer', 'Fabrikant', 'Fabricant', 'Produttore', 'Fabricante', 'Producent'],
    ['Nicht erkennbar', 'Cannot be determined', 'Niet te bepalen', 'Non identifiable', 'Non riconoscibile', 'No identificable', 'Nie do ustalenia'],
    ['Wird geladen …', 'Loading …', 'Laden …', 'Chargement …', 'Caricamento …', 'Cargando …', 'Wczytywanie …'],
    ['Unbekannt', 'Unknown', 'Onbekend', 'Inconnu', 'Sconosciuto', 'Desconocido', 'Nieznany'],
    ['Modell', 'Model', 'Model', 'Modèle', 'Modello', 'Modelo', 'Model'],
    ['Vermutlich', 'Probably', 'Vermoedelijk', 'Probablement', 'Probabilmente', 'Probablemente', 'Prawdopodobnie'],
    ['In Home Assistant seit', 'In Home Assistant since', 'In Home Assistant sinds', 'Dans Home Assistant depuis', 'In Home Assistant dal', 'En Home Assistant desde', 'W Home Assistant od'],
    ['Das Gerät nutzt eine <b>zufällige MAC-Adresse</b>. Das machen vor allem Smartphones, Tablets und Notebooks. Ein Hersteller lässt sich daraus nicht ableiten, und nach einem Wechsel erscheint es als neues Gerät.', 'The device uses a <b>random MAC address</b>. Smartphones, tablets and laptops in particular do this. The manufacturer cannot be derived from it, and after a change it appears as a new device.', 'Het apparaat gebruikt een <b>willekeurig MAC-adres</b>. Dat doen vooral smartphones, tablets en laptops. De fabrikant is daaruit niet af te leiden en na een wissel verschijnt het als nieuw apparaat.', 'L\'appareil utilise une <b>adresse MAC aléatoire</b>. C\'est surtout le cas des smartphones, tablettes et ordinateurs portables. Le fabricant ne peut pas en être déduit et, après un changement, l\'appareil apparaît comme nouveau.', 'Il dispositivo usa un <b>indirizzo MAC casuale</b>. Lo fanno soprattutto smartphone, tablet e portatili. Non se ne può ricavare il produttore e dopo un cambio appare come nuovo dispositivo.', 'El dispositivo usa una <b>dirección MAC aleatoria</b>. Lo hacen sobre todo móviles, tabletas y portátiles. No permite deducir el fabricante y, tras un cambio, aparece como dispositivo nuevo.', 'Urządzenie używa <b>losowego adresu MAC</b>. Robią tak głównie smartfony, tablety i laptopy. Nie da się z niego ustalić producenta, a po zmianie pojawia się jako nowe urządzenie.'],
    ['Name in Home Assistant', 'Name in Home Assistant', 'Naam in Home Assistant', 'Nom dans Home Assistant', 'Nome in Home Assistant', 'Nombre en Home Assistant', 'Nazwa w Home Assistant'],
    ['Gespeichert', 'Saved', 'Opgeslagen', 'Enregistré', 'Salvato', 'Guardado', 'Zapisano'],
    ['Umbenennen', 'Rename', 'Hernoemen', 'Renommer', 'Rinomina', 'Cambiar nombre', 'Zmień nazwę'],
    ['Bekannt', 'Known', 'Bekend', 'Connu', 'Conosciuto', 'Conocido', 'Znane'],
    ['Als bekannt markieren', 'Mark as known', 'Als bekend markeren', 'Marquer comme connu', 'Segna come conosciuto', 'Marcar como conocido', 'Oznacz jako znane'],
    ['bekannt', 'known', 'bekend', 'connu', 'conosciuto', 'conocido', 'znane'],
    ['noch nicht zugeordnet', 'not assigned yet', 'nog niet toegewezen', 'pas encore identifié', 'non ancora assegnato', 'aún sin identificar', 'jeszcze nieprzypisane'],
    ['Zum Ausschalten nochmal tippen', 'Tap again to turn off', 'Tik nogmaals om uit te schakelen', 'Toucher à nouveau pour désactiver', 'Tocca di nuovo per disattivare', 'Toca otra vez para apagar', 'Dotknij ponownie, aby wyłączyć'],
    ['Aus', 'Off', 'Uit', 'Désactivé', 'Disattivato', 'Apagado', 'Wyłączone'],
    ['Nicht verfügbar', 'Unavailable', 'Niet beschikbaar', 'Indisponible', 'Non disponibile', 'No disponible', 'Niedostępne'],
    ['Schließen', 'Close', 'Sluiten', 'Fermer', 'Chiudi', 'Cerrar', 'Zamknij'],
    ['Verlauf öffnen', 'Open history', 'Geschiedenis openen', 'Ouvrir l\'historique', 'Apri cronologia', 'Abrir historial', 'Otwórz historię'],
    ['Online', 'Online', 'Online', 'En ligne', 'Online', 'Conectado', 'Online'],
    ['Offline', 'Offline', 'Offline', 'Hors ligne', 'Offline', 'Desconectado', 'Offline'],
    ['Signal', 'Signal', 'Signaal', 'Signal', 'Segnale', 'Señal', 'Sygnał'],
    ['Linkrate', 'Link rate', 'Linksnelheid', 'Débit de liaison', 'Velocità di collegamento', 'Velocidad de enlace', 'Prędkość łącza'],
    ['Linkrate maximal', 'Maximum link rate', 'Maximale linksnelheid', 'Débit de liaison maximal', 'Velocità massima di collegamento', 'Velocidad de enlace máxima', 'Maksymalna prędkość łącza'],
    ['Heute online', 'Online today', 'Vandaag online', 'En ligne aujourd\'hui', 'Online oggi', 'Conectado hoy', 'Dziś online'],
    ['Funkband', 'Wi-Fi band', 'Wifi-band', 'Bande Wi-Fi', 'Banda Wi-Fi', 'Banda wifi', 'Pasmo Wi-Fi'],
    ['Kanal {0}', 'Channel {0}', 'Kanaal {0}', 'Canal {0}', 'Canale {0}', 'Canal {0}', 'Kanał {0}'],
    ['Netz', 'Network', 'Netwerk', 'Réseau', 'Rete', 'Red', 'Sieć'],
    ['Gastnetz', 'Guest network', 'Gastnetwerk', 'Réseau invité', 'Rete ospiti', 'Red de invitados', 'Sieć gościnna'],
    ['Zuletzt gesehen', 'Last seen', 'Laatst gezien', 'Vu pour la dernière fois', 'Visto l\'ultima volta', 'Visto por última vez', 'Ostatnio widziane'],
    ['vor {0}', '{0} ago', '{0} geleden', 'il y a {0}', '{0} fa', 'hace {0}', '{0} temu'],
    ['Bewertung', 'Rating', 'Beoordeling', 'Évaluation', 'Valutazione', 'Valoración', 'Ocena'],
    ['{0} von 100', '{0} of 100', '{0} van 100', '{0} sur 100', '{0} su 100', '{0} de 100', '{0} na 100'],
    ['Signal nicht gemessen', 'Signal not measured', 'Signaal niet gemeten', 'Signal non mesuré', 'Segnale non misurato', 'Señal no medida', 'Sygnał niezmierzony'],
    ['keine Auffälligkeiten', 'nothing unusual', 'geen bijzonderheden', 'rien à signaler', 'nessuna anomalia', 'sin incidencias', 'bez uwag'],
    ['Letzte 24 Stunden', 'Last 24 hours', 'Laatste 24 uur', 'Dernières 24 heures', 'Ultime 24 ore', 'Últimas 24 horas', 'Ostatnie 24 godziny'],
    ['Letzte {0} Tage', 'Last {0} days', 'Laatste {0} dagen', '{0} derniers jours', 'Ultimi {0} giorni', 'Últimos {0} días', 'Ostatnie {0} dni'],
    ['jetzt', 'now', 'nu', 'maintenant', 'ora', 'ahora', 'teraz'],
    ['{0} % der Zeit', '{0} % of the time', '{0} % van de tijd', '{0} % du temps', '{0} % del tempo', '{0} % del tiempo', '{0} % czasu'],
    ['Signalverlauf', 'Signal history', 'Signaalverloop', 'Historique du signal', 'Andamento del segnale', 'Historial de señal', 'Przebieg sygnału'],
    ['{0} bis {1} dBm', '{0} to {1} dBm', '{0} tot {1} dBm', '{0} à {1} dBm', 'da {0} a {1} dBm', '{0} a {1} dBm', '{0} do {1} dBm'],
    ['{0} insgesamt', '{0} in total', '{0} in totaal', '{0} au total', '{0} in totale', '{0} en total', 'łącznie {0}'],
    ['Was hilft', 'What helps', 'Wat helpt', 'Ce qui aide', 'Cosa aiuta', 'Qué ayuda', 'Co pomoże'],
    ['Netzwerk', 'Network', 'Netwerk', 'Réseau', 'Rete', 'Red', 'Sieć'],
    ['Hostname', 'Host name', 'Hostnaam', 'Nom d\'hôte', 'Nome host', 'Nombre de host', 'Nazwa hosta'],
    ['Feste IP, Markierung entfernen', 'Static IP, remove mark', 'Vast IP, markering verwijderen', 'IP fixe, retirer le marquage', 'IP fisso, rimuovi contrassegno', 'IP fija, quitar marca', 'Stały IP, usuń oznaczenie'],
    ['Als feste IP markieren', 'Mark as static IP', 'Als vast IP markeren', 'Marquer comme IP fixe', 'Segna come IP fisso', 'Marcar como IP fija', 'Oznacz jako stały IP'],
    ['Wecksignal gesendet', 'Wake signal sent', 'Weksignaal verzonden', 'Signal de réveil envoyé', 'Segnale di riattivazione inviato', 'Señal de activación enviada', 'Wysłano sygnał wybudzenia'],
    ['Aufwecken', 'Wake up', 'Wekken', 'Réveiller', 'Riattiva', 'Despertar', 'Wybudź'],
    ['Taste erscheint in etwa 30 Sekunden', 'Button appears in about 30 seconds', 'Knop verschijnt over ongeveer 30 seconden', 'Le bouton apparaît dans environ 30 secondes', 'Il pulsante appare tra circa 30 secondi', 'El botón aparece en unos 30 segundos', 'Przycisk pojawi się za około 30 sekund'],
    ['Aufwecken einrichten', 'Set up wake-up', 'Wekken instellen', 'Configurer le réveil', 'Configura riattivazione', 'Configurar activación', 'Skonfiguruj wybudzanie'],
    ['Das Internet ist getrennt', 'The internet connection is down', 'De internetverbinding is verbroken', 'La connexion Internet est coupée', 'La connessione Internet è interrotta', 'La conexión a Internet está cortada', 'Połączenie z internetem jest przerwane'],
    ['Prüfe Störungsmeldungen deines Anbieters und die Ereignisse in der FRITZ!Box.', 'Check your provider\'s outage reports and the event log of the FRITZ!Box.', 'Controleer storingsmeldingen van je provider en de gebeurtenissen in de FRITZ!Box.', 'Consultez les incidents signalés par votre fournisseur et les événements de la FRITZ!Box.', 'Controlla gli avvisi di guasto del provider e gli eventi del FRITZ!Box.', 'Consulta los avisos de avería de tu proveedor y los eventos de la FRITZ!Box.', 'Sprawdź komunikaty o awariach dostawcy i zdarzenia w FRITZ!Box.'],
    ['{0} ungeplante Neuverbindungen in 7 Tagen', '{0} unplanned reconnects in 7 days', '{0} ongeplande herverbindingen in 7 dagen', '{0} reconnexions imprévues en 7 jours', '{0} riconnessioni impreviste in 7 giorni', '{0} reconexiones imprevistas en 7 días', 'Nieplanowane ponowne połączenia w 7 dni: {0}'],
    ['Üblich ist höchstens eine pro Tag, und dann immer zur gleichen Zeit. Die Karte „Leitung“ zeigt die Zeitpunkte.', 'One per day at most is usual, and then always at the same time. The “Line” card shows when they happened.', 'Hoogstens één per dag is gebruikelijk, en dan steeds op dezelfde tijd. De kaart "Lijn" toont de tijdstippen.', 'Une par jour au maximum est normal, et toujours à la même heure. La carte « Ligne » indique les heures.', 'Al massimo una al giorno è normale, e sempre alla stessa ora. La scheda "Linea" mostra gli orari.', 'Lo normal es una al día como máximo, y siempre a la misma hora. La tarjeta «Línea» muestra las horas.', 'Zwykle zdarza się najwyżej jedno dziennie, zawsze o tej samej porze. Godziny pokazuje karta „Linia”.'],
    ['Störabstand der Leitung nur {0} dB', 'Noise margin of the line only {0} dB', 'Ruismarge van de lijn slechts {0} dB', 'Marge de bruit de la ligne de seulement {0} dB', 'Margine di rumore della linea di soli {0} dB', 'Margen de ruido de la línea de solo {0} dB', 'Margines szumów linii tylko {0} dB'],
    ['Unter 6 dB steigt das Risiko für Abbrüche. Prüfe TAE-Dose und Kabel, danach sprich den Anbieter an.', 'Below 6 dB the risk of dropouts rises. Check the wall socket and cable, then contact your provider.', 'Onder 6 dB neemt de kans op uitval toe. Controleer wandcontactdoos en kabel en neem daarna contact op met je provider.', 'En dessous de 6 dB, le risque de coupure augmente. Vérifiez la prise murale et le câble, puis contactez votre fournisseur.', 'Sotto i 6 dB aumenta il rischio di interruzioni. Controlla presa e cavo, poi contatta il provider.', 'Por debajo de 6 dB aumenta el riesgo de cortes. Revisa la roseta y el cable y después contacta con tu proveedor.', 'Poniżej 6 dB rośnie ryzyko przerw. Sprawdź gniazdko i kabel, a potem skontaktuj się z dostawcą.'],
    ['{0} mit vielen Geräten zugleich', '{0} with many devices at once', '{0} met veel apparaten tegelijk', '{0} avec de nombreux appareils à la fois', '{0} con molti dispositivi insieme', '{0} con muchos dispositivos a la vez', '{0} wielu urządzeń naraz'],
    ['Ausfall', 'outage', 'uitval', 'panne', 'guasto', 'caída', 'awaria'],
    ['Ausfälle', 'outages', 'uitvallen', 'pannes', 'guasti', 'caídas', 'awarie^awarii'],
    ['Zuletzt {0} mit {1} Geräten. Das passt zu Neustart, Kanalwechsel oder einem Problem am Zugangspunkt. Einzelnen Geräten wird das nicht angerechnet.', 'Most recently {0} with {1} devices. This fits a restart, a channel change or a problem at the access point. It is not held against individual devices.', 'Laatst {0} met {1} apparaten. Dat past bij een herstart, kanaalwissel of probleem bij het toegangspunt. Afzonderlijke apparaten wordt dit niet aangerekend.', 'Dernière en date : {0} avec {1} appareils. Cela correspond à un redémarrage, un changement de canal ou un problème du point d\'accès. Ce n\'est pas imputé aux appareils.', 'L\'ultima {0} con {1} dispositivi. È compatibile con un riavvio, un cambio di canale o un problema al punto di accesso. Non pesa sui singoli dispositivi.', 'La última, {0} con {1} dispositivos. Encaja con un reinicio, un cambio de canal o un problema del punto de acceso. No penaliza a cada dispositivo.', 'Ostatnio {0}, liczba urządzeń: {1}. Pasuje to do restartu, zmiany kanału lub problemu z punktem dostępowym. Nie obciąża to poszczególnych urządzeń.'],
    ['{0}: {1} von {2} WLAN-Geräten mit schwachem Signal', '{0}: {1} of {2} Wi-Fi devices with a weak signal', '{0}: {1} van {2} wifi-apparaten met zwak signaal', '{0} : {1} appareils Wi-Fi sur {2} avec un signal faible', '{0}: {1} dispositivi Wi-Fi su {2} con segnale debole', '{0}: {1} de {2} dispositivos wifi con señal débil', '{0}: {1} z {2} urządzeń Wi-Fi ze słabym sygnałem'],
    ['Der Zugangspunkt steht ungünstig, oder die Geräte hängen am falschen. Ändere den Standort oder ergänze einen Repeater.', 'The access point is poorly placed, or the devices use the wrong one. Move it or add a repeater.', 'Het toegangspunt staat ongunstig, of de apparaten gebruiken het verkeerde. Verplaats het of voeg een repeater toe.', 'Le point d\'accès est mal placé ou les appareils utilisent le mauvais. Déplacez-le ou ajoutez un répéteur.', 'Il punto di accesso è in una posizione sfavorevole o i dispositivi usano quello sbagliato. Spostalo o aggiungi un ripetitore.', 'El punto de acceso está mal situado o los dispositivos usan el equivocado. Cámbialo de sitio o añade un repetidor.', 'Punkt dostępowy stoi niekorzystnie albo urządzenia korzystają z niewłaściwego. Przestaw go lub dodaj repeater.'],
    ['{0} ist schwach angebunden ({1} dBm)', '{0} is poorly connected ({1} dBm)', '{0} is zwak verbonden ({1} dBm)', '{0} est mal relié ({1} dBm)', '{0} è collegato debolmente ({1} dBm)', '{0} tiene un enlace débil ({1} dBm)', '{0} ma słabe połączenie ({1} dBm)'],
    ['Alle Geräte an diesem Repeater werden dadurch langsamer. Stell ihn näher an {0} oder verbinde ihn per LAN-Kabel.', 'This slows down every device on this repeater. Move it closer to {0} or connect it with a LAN cable.', 'Daardoor worden alle apparaten op deze repeater trager. Zet hem dichter bij {0} of verbind hem met een LAN-kabel.', 'Tous les appareils de ce répéteur en sont ralentis. Rapprochez-le de {0} ou reliez-le par câble LAN.', 'Rallenta tutti i dispositivi su questo ripetitore. Avvicinalo a {0} o collegalo con un cavo LAN.', 'Ralentiza todos los dispositivos de este repetidor. Acércalo a {0} o conéctalo con un cable LAN.', 'Spowalnia to wszystkie urządzenia na tym repeaterze. Przysuń go do {0} lub podłącz kablem LAN.'],
    ['Aussetzer häufen sich zwischen {0} und {1} Uhr', 'Dropouts cluster between {0}:00 and {1}:00', 'Onderbrekingen vallen vaak tussen {0} en {1} uur', 'Les coupures se concentrent entre {0} h et {1} h', 'Le interruzioni si concentrano tra le {0} e le {1}', 'Los cortes se concentran entre las {0} y las {1} h', 'Przerwy skupiają się między {0}:00 a {1}:00'],
    ['{0} von {1} liegen in diesem Zeitfenster. Das spricht für etwas Regelmäßiges wie Zeitschaltung, Backup oder automatische Kanalwahl.', '{0} of {1} fall into this window. That points to something regular such as a timer, a backup or automatic channel selection.', '{0} van {1} vallen in dit tijdvak. Dat wijst op iets regelmatigs, zoals een tijdschakelaar, back-up of automatische kanaalkeuze.', '{0} sur {1} tombent dans ce créneau. Cela évoque un événement régulier : minuterie, sauvegarde ou choix automatique du canal.', '{0} su {1} cadono in questa fascia. Fa pensare a qualcosa di regolare come un timer, un backup o la scelta automatica del canale.', '{0} de {1} caen en esta franja. Apunta a algo periódico, como un temporizador, una copia de seguridad o la elección automática de canal.', '{0} z {1} przypada na ten przedział. Wskazuje to na coś regularnego, np. wyłącznik czasowy, kopię zapasową lub automatyczny wybór kanału.'],
    ['Internet', 'Internet', 'Internet', 'Internet', 'Internet', 'Internet', 'Internet'],
    ['Stabilität', 'Stability', 'Stabiliteit', 'Stabilité', 'Stabilità', 'Estabilidad', 'Stabilność'],
    ['Kein Internet', 'No internet', 'Geen internet', 'Pas d\'Internet', 'Nessuna connessione Internet', 'Sin Internet', 'Brak internetu'],
    ['Dein Netz', 'Your network', 'Je netwerk', 'Votre réseau', 'La tua rete', 'Tu red', 'Twoja sieć'],
    ['{0} Probleme', '{0} problems', '{0} problemen', '{0} des problèmes', '{0} problemi', '{0} problemas', '{0} problemy'],
    ['Gerät hat', 'device has', 'apparaat heeft', 'appareil a', 'dispositivo ha', 'dispositivo tiene', 'urządzenie ma'],
    ['Geräte haben', 'devices have', 'apparaten hebben', 'appareils ont', 'dispositivi hanno', 'dispositivos tienen', 'urządzenia mają^urządzeń ma'],
    ['Läuft, mit kleinen Schwächen', 'Running, with minor weaknesses', 'Werkt, met kleine zwakke plekken', 'Fonctionne, avec de petites faiblesses', 'Funziona, con piccole debolezze', 'Funciona, con pequeñas debilidades', 'Działa, z drobnymi słabościami'],
    ['Dein Netz läuft rund', 'Your network is running smoothly', 'Je netwerk draait soepel', 'Votre réseau fonctionne bien', 'La tua rete funziona bene', 'Tu red funciona bien', 'Twoja sieć działa bez zarzutu'],
    ['{0} · {1} online', '{0} · {1} online', '{0} · {1} online', '{0} · {1} en ligne', '{0} · {1} online', '{0} · {1} en línea', '{0} · {1} online'],
    ['nicht gemessen', 'not measured', 'niet gemeten', 'non mesuré', 'non misurato', 'no medido', 'nie zmierzono'],
    [' Prozent', ' percent', ' procent', ' pour cent', ' percento', ' por ciento', ' procent'],
    ['Gerät', 'device', 'apparaat', 'appareil', 'dispositivo', 'dispositivo', 'urządzenie'],
    ['Geräte', 'devices', 'apparaten', 'appareils', 'dispositivi', 'dispositivos', 'urządzenia^urządzeń'],
    ['Download', 'Download', 'Download', 'Descendant', 'Download', 'Bajada', 'Pobieranie'],
    ['Upload', 'Upload', 'Upload', 'Montant', 'Upload', 'Subida', 'Wysyłanie'],
    ['Verbunden seit', 'Connected for', 'Verbonden sinds', 'Connecté depuis', 'Connesso da', 'Conectado desde hace', 'Połączono od'],
    ['Neu im Netz', 'New on the network', 'Nieuw in het netwerk', 'Nouveau sur le réseau', 'Nuovo in rete', 'Nuevo en la red', 'Nowe w sieci'],
    ['Verfügbarkeit', 'Availability', 'Beschikbaarheid', 'Disponibilité', 'Disponibilità', 'Disponibilidad', 'Dostępność'],
    ['letzte 7 Tage', 'last 7 days', 'laatste 7 dagen', '7 derniers jours', 'ultimi 7 giorni', 'últimos 7 días', 'ostatnie 7 dni'],
    ['Verlauf wird ausgewertet …', 'Analysing history …', 'Geschiedenis analyseren …', 'Analyse de l\'historique …', 'Analisi della cronologia …', 'Analizando el historial …', 'Analizowanie historii …'],
    ['Das fällt auf', 'Worth a look', 'Dit valt op', 'Points à surveiller', 'Da notare', 'Lo que llama la atención', 'Na co zwrócić uwagę'],
    ['und {0} weitere in der Analyse', 'and {0} more in the analysis', 'en {0} meer in de analyse', 'et {0} autres dans l\'analyse', 'e altri {0} nell\'analisi', 'y {0} más en el análisis', 'i {0} więcej w analizie'],
    ['Geräte im Blick', 'Devices to watch', 'Apparaten in beeld', 'Appareils à surveiller', 'Dispositivi da tenere d\'occhio', 'Dispositivos a vigilar', 'Urządzenia do obserwacji'],
    ['{0} % von {1}', '{0} % of {1}', '{0} % van {1}', '{0} % de {1}', '{0} % di {1}', '{0} % de {1}', '{0} % z {1}'],
    ['<b>Anzeigen</b>', '<b>Show</b>', '<b>Tonen</b>', '<b>Afficher</b>', '<b>Mostra</b>', '<b>Mostrar</b>', '<b>Pokaż</b>'],
    ['Status unbekannt', 'Status unknown', 'Status onbekend', 'État inconnu', 'Stato sconosciuto', 'Estado desconocido', 'Stan nieznany'],
    ['Verbunden', 'Connected', 'Verbonden', 'Connecté', 'Connesso', 'Conectado', 'Połączono'],
    ['Leitung da, kein Internet', 'Line up, no internet', 'Lijn actief, geen internet', 'Ligne active, pas d\'Internet', 'Linea attiva, nessun Internet', 'Línea activa, sin Internet', 'Linia działa, brak internetu'],
    ['Getrennt', 'Disconnected', 'Verbroken', 'Déconnecté', 'Disconnesso', 'Desconectado', 'Rozłączono'],
    ['über {0}', 'via {0}', 'via {0}', 'via {0}', 'tramite {0}', 'por {0}', 'przez {0}'],
    ['Diese FRITZ!Box liefert keine Durchsatzwerte. Aktiviere dort „Statusinformationen über UPnP übertragen“.', 'This FRITZ!Box provides no throughput values. Enable “Transmit status information over UPnP” there.', 'Deze FRITZ!Box levert geen doorvoerwaarden. Schakel daar "Statusinformatie via UPnP verzenden" in.', 'Cette FRITZ!Box ne fournit pas de débits. Activez-y la transmission des informations d\'état par UPnP.', 'Questo FRITZ!Box non fornisce valori di traffico. Attiva lì la trasmissione delle informazioni di stato tramite UPnP.', 'Esta FRITZ!Box no ofrece valores de tráfico. Activa en ella el envío de información de estado por UPnP.', 'Ta FRITZ!Box nie podaje przepustowości. Włącz w niej przesyłanie informacji o stanie przez UPnP.'],
    ['Neu verbinden', 'Reconnect', 'Opnieuw verbinden', 'Reconnecter', 'Riconnetti', 'Reconectar', 'Połącz ponownie'],
    ['Internet kurz trennen?', 'Cut internet briefly?', 'Internet kort verbreken?', 'Couper brièvement Internet ?', 'Interrompere brevemente Internet?', '¿Cortar Internet un momento?', 'Na chwilę rozłączyć internet?'],
    ['1 Stunde', '1 hour', '1 uur', '1 heure', '1 ora', '1 hora', '1 godzina'],
    ['6 Stunden', '6 hours', '6 uur', '6 heures', '6 ore', '6 horas', '6 godzin'],
    ['24 Stunden', '24 hours', '24 uur', '24 heures', '24 ore', '24 horas', '24 godziny'],
    ['Noch keine Langzeitstatistik vorhanden', 'No long-term statistics available yet', 'Nog geen langetermijnstatistieken beschikbaar', 'Pas encore de statistiques à long terme', 'Statistiche a lungo termine non ancora disponibili', 'Aún no hay estadísticas a largo plazo', 'Brak jeszcze statystyk długoterminowych'],
    ['1 Std.', '1 h', '1 u', '1 h', '1 h', '1 h', '1 godz.'],
    ['6 Std.', '6 h', '6 u', '6 h', '6 h', '6 h', '6 godz.'],
    ['Datenverkehr', 'Traffic', 'Dataverkeer', 'Trafic', 'Traffico', 'Tráfico', 'Ruch danych'],
    ['Keine Durchsatz-Sensoren vorhanden.', 'No throughput sensors available.', 'Geen doorvoersensoren aanwezig.', 'Aucun capteur de débit disponible.', 'Nessun sensore di traffico disponibile.', 'No hay sensores de tráfico.', 'Brak czujników przepustowości.'],
    ['Höchstes Stundenmittel', 'Highest hourly average', 'Hoogste uurgemiddelde', 'Moyenne horaire maximale', 'Media oraria più alta', 'Media horaria máxima', 'Najwyższa średnia godzinowa'],
    ['Spitze', 'Peak', 'Piek', 'Pic', 'Picco', 'Pico', 'Szczyt'],
    ['Datenvolumen pro Tag', 'Data volume per day', 'Datavolume per dag', 'Volume de données par jour', 'Volume dati al giorno', 'Volumen de datos por día', 'Ilość danych na dzień'],
    ['Diesen Monat erfasst', 'Recorded this month', 'Deze maand vastgelegd', 'Enregistré ce mois-ci', 'Registrato questo mese', 'Registrado este mes', 'Zapisano w tym miesiącu'],
    ['Dieser Monat', 'This month', 'Deze maand', 'Ce mois-ci', 'Questo mese', 'Este mes', 'Ten miesiąc'],
    ['Pro Tag im Schnitt', 'Daily average', 'Gemiddeld per dag', 'Moyenne par jour', 'Media giornaliera', 'Media diaria', 'Średnio dziennie'],
    ['Hochrechnung Monatsende', 'Projected month end', 'Prognose maandeinde', 'Projection fin de mois', 'Previsione a fine mese', 'Previsión a fin de mes', 'Prognoza na koniec miesiąca'],
    ['{0} % vom Tarif ({1})', '{0} % of your plan ({1})', '{0} % van je abonnement ({1})', '{0} % du forfait ({1})', '{0} % del contratto ({1})', '{0} % de la tarifa ({1})', '{0} % umowy ({1})'],
    ['davon nutzbar {0}', '{0} of it usable', 'daarvan bruikbaar {0}', 'dont {0} utilisables', 'di cui utilizzabili {0}', 'de ellos utilizables {0}', 'w tym użyteczne {0}'],
    ['Instabil', 'Unstable', 'Instabiel', 'Instable', 'Instabile', 'Inestable', 'Niestabilna'],
    ['Beobachten', 'Keep an eye on it', 'In de gaten houden', 'À surveiller', 'Da osservare', 'Vigilar', 'Do obserwacji'],
    ['Stabil', 'Stable', 'Stabiel', 'Stable', 'Stabile', 'Estable', 'Stabilna'],
    ['Wird geprüft', 'Checking', 'Wordt gecontroleerd', 'Vérification', 'Verifica in corso', 'Comprobando', 'Sprawdzanie'],
    ['Leitung', 'Line', 'Lijn', 'Ligne', 'Linea', 'Línea', 'Linia'],
    ['Anschluss über {0}', 'Connected via {0}', 'Aansluiting via {0}', 'Raccordement via {0}', 'Collegamento tramite {0}', 'Conexión por {0}', 'Łącze przez {0}'],
    ['Leitungsqualität', 'Line quality', 'Lijnkwaliteit', 'Qualité de la ligne', 'Qualità della linea', 'Calidad de la línea', 'Jakość linii'],
    ['Störabstand ↓', 'Noise margin ↓', 'Ruismarge ↓', 'Marge de bruit ↓', 'Margine di rumore ↓', 'Margen de ruido ↓', 'Margines szumów ↓'],
    ['Störabstand ↑', 'Noise margin ↑', 'Ruismarge ↑', 'Marge de bruit ↑', 'Margine di rumore ↑', 'Margen de ruido ↑', 'Margines szumów ↑'],
    ['Dämpfung ↓', 'Attenuation ↓', 'Demping ↓', 'Atténuation ↓', 'Attenuazione ↓', 'Atenuación ↓', 'Tłumienie ↓'],
    ['Dämpfung ↑', 'Attenuation ↑', 'Demping ↑', 'Atténuation ↑', 'Attenuazione ↑', 'Atenuación ↑', 'Tłumienie ↑'],
    ['Störabstand und Dämpfung sind ab Werk deaktiviert. Aktiviere die vier Entitäten beim Gerät deiner FRITZ!Box, dann erscheinen sie hier.', 'Noise margin and attenuation are disabled by default. Enable the four entities on your FRITZ!Box device and they will appear here.', 'Ruismarge en demping zijn standaard uitgeschakeld. Schakel de vier entiteiten bij het apparaat van je FRITZ!Box in, dan verschijnen ze hier.', 'La marge de bruit et l\'atténuation sont désactivées par défaut. Activez les quatre entités de votre FRITZ!Box pour les voir ici.', 'Margine di rumore e attenuazione sono disattivati di default. Attiva le quattro entità del tuo FRITZ!Box e appariranno qui.', 'El margen de ruido y la atenuación están desactivados de fábrica. Activa las cuatro entidades de tu FRITZ!Box y aparecerán aquí.', 'Margines szumów i tłumienie są domyślnie wyłączone. Włącz cztery encje swojej FRITZ!Box, a pojawią się tutaj.'],
    ['Neuverbindungen', 'Reconnects', 'Herverbindingen', 'Reconnexions', 'Riconnessioni', 'Reconexiones', 'Ponowne połączenia'],
    ['dauert an', 'ongoing', 'duurt nog voort', 'en cours', 'in corso', 'continúa', 'trwa'],
    ['kurz', 'brief', 'kort', 'bref', 'breve', 'breve', 'krótko'],
    ['<b>{0} immer etwa zur gleichen Zeit</b> (gegen {1} Uhr). Das ist vermutlich die automatische Trennung und zählt nicht als Störung.', '<b>{0}, always at about the same time</b> (around {1}). This is probably the automatic disconnection and does not count as a fault.', '<b>{0}, steeds rond dezelfde tijd</b> (rond {1} uur). Dit is waarschijnlijk de automatische verbreking en telt niet als storing.', '<b>{0}, toujours à peu près à la même heure</b> (vers {1}). Il s\'agit probablement de la déconnexion automatique, qui ne compte pas comme incident.', '<b>{0}, sempre più o meno alla stessa ora</b> (verso le {1}). È probabilmente la disconnessione automatica e non conta come guasto.', '<b>{0}, siempre más o menos a la misma hora</b> (hacia las {1}). Probablemente sea la desconexión automática y no cuenta como avería.', '<b>{0}, zawsze mniej więcej o tej samej porze</b> (około {1}). To zapewne automatyczne rozłączenie i nie liczy się jako awaria.'],
    ['Trennung', 'disconnection', 'verbreking', 'déconnexion', 'disconnessione', 'desconexión', 'rozłączenie'],
    ['Trennungen', 'disconnections', 'verbrekingen', 'déconnexions', 'disconnessioni', 'desconexiones', 'rozłączenia^rozłączeń'],
    ['{0} % verfügbar', '{0} % available', '{0} % beschikbaar', '{0} % disponible', '{0} % disponibile', '{0} % disponible', '{0} % dostępności'],
    ['Zugangspunkt', 'Access point', 'Toegangspunt', 'Point d\'accès', 'Punto di accesso', 'Punto de acceso', 'Punkt dostępowy'],
    ['online', 'online', 'online', 'en ligne', 'online', 'conectado', 'online'],
    ['{0} weitere anzeigen', 'Show {0} more', '{0} meer tonen', 'Afficher {0} de plus', 'Mostra altri {0}', 'Mostrar {0} más', 'Pokaż jeszcze {0}'],
    ['Keine Geräte gefunden. Schalte in den Optionen der Integration die Netzwerkgeräte-Verfolgung ein.', 'No devices found. Enable network device tracking in the integration\'s options.', 'Geen apparaten gevonden. Schakel in de opties van de integratie het volgen van netwerkapparaten in.', 'Aucun appareil trouvé. Activez le suivi des appareils réseau dans les options de l\'intégration.', 'Nessun dispositivo trovato. Attiva il tracciamento dei dispositivi di rete nelle opzioni dell\'integrazione.', 'No se han encontrado dispositivos. Activa el seguimiento de dispositivos de red en las opciones de la integración.', 'Nie znaleziono urządzeń. Włącz śledzenie urządzeń sieciowych w opcjach integracji.'],
    ['Netzwerk unbekannt', 'Unknown network', 'Netwerk onbekend', 'Réseau inconnu', 'Rete sconosciuta', 'Red desconocida', 'Nieznana sieć'],
    ['zuletzt vor {0}', 'last seen {0} ago', 'laatst {0} geleden', 'vu il y a {0}', 'visto {0} fa', 'visto hace {0}', 'ostatnio {0} temu'],
    ['offline', 'offline', 'offline', 'hors ligne', 'offline', 'desconectado', 'offline'],
    ['Gast', 'Guest', 'Gast', 'Invité', 'Ospite', 'Invitado', 'Gość'],
    ['Name, Hersteller, IP oder WLAN', 'Name, manufacturer, IP or Wi-Fi', 'Naam, fabrikant, IP of wifi', 'Nom, fabricant, IP ou Wi-Fi', 'Nome, produttore, IP o Wi-Fi', 'Nombre, fabricante, IP o wifi', 'Nazwa, producent, IP lub Wi-Fi'],
    ['Geräte suchen', 'Search devices', 'Apparaten zoeken', 'Rechercher des appareils', 'Cerca dispositivi', 'Buscar dispositivos', 'Szukaj urządzeń'],
    ['{0} von {1} Geräten online', '{0} of {1} devices online', '{0} van {1} apparaten online', '{0} appareils sur {1} en ligne', '{0} dispositivi su {1} online', '{0} de {1} dispositivos conectados', '{0} z {1} urządzeń online'],
    ['Die FRITZ!Box liefert keine Mesh-Informationen, deshalb fehlen Zugangspunkt und Verbindungsart. Ist in den Optionen der Integration die „alte Erkennungsmethode“ aktiv, schalte sie aus.', 'The FRITZ!Box provides no mesh information, so access point and connection type are missing. If the “old discovery method” is enabled in the integration\'s options, turn it off.', 'De FRITZ!Box levert geen mesh-informatie, daarom ontbreken toegangspunt en verbindingstype. Is in de opties van de integratie de "oude detectiemethode" actief, schakel die dan uit.', 'La FRITZ!Box ne fournit pas d\'informations Mesh : le point d\'accès et le type de connexion manquent donc. Si « l\'ancienne méthode de détection » est active dans les options de l\'intégration, désactivez-la.', 'Il FRITZ!Box non fornisce informazioni Mesh, quindi mancano punto di accesso e tipo di connessione. Se nelle opzioni dell\'integrazione è attivo il "vecchio metodo di rilevamento", disattivalo.', 'La FRITZ!Box no ofrece información Mesh, por eso faltan el punto de acceso y el tipo de conexión. Si el «método de detección antiguo» está activo en las opciones de la integración, desactívalo.', 'FRITZ!Box nie podaje informacji Mesh, dlatego brakuje punktu dostępowego i rodzaju połączenia. Jeśli w opcjach integracji włączona jest „stara metoda wykrywania”, wyłącz ją.'],
    ['Alle', 'All', 'Alle', 'Tous', 'Tutti', 'Todos', 'Wszystkie'],
    ['Schwach', 'Weak', 'Zwak', 'Faible', 'Debole', 'Débil', 'Słabe'],
    ['Kein Gerät passt zu dieser Auswahl.', 'No device matches this selection.', 'Geen apparaat past bij deze selectie.', 'Aucun appareil ne correspond à cette sélection.', 'Nessun dispositivo corrisponde a questa selezione.', 'Ningún dispositivo coincide con esta selección.', 'Żadne urządzenie nie pasuje do wyboru.'],
    ['Alle {0} anzeigen', 'Show all {0}', 'Alle {0} tonen', 'Tout afficher ({0})', 'Mostra tutti ({0})', 'Mostrar todos ({0})', 'Pokaż wszystkie ({0})'],
    ['3 Tage', '3 days', '3 dagen', '3 jours', '3 giorni', '3 días', '3 dni'],
    ['Analyse', 'Analysis', 'Analyse', 'Analyse', 'Analisi', 'Análisis', 'Analiza'],
    ['Kein Gerät ist auffällig', 'No device stands out', 'Geen apparaat valt op', 'Aucun appareil à signaler', 'Nessun dispositivo anomalo', 'Ningún dispositivo llama la atención', 'Żadne urządzenie nie budzi uwag'],
    ['Weder schwache Signale noch wiederholte Aussetzer.', 'Neither weak signals nor repeated dropouts.', 'Geen zwakke signalen en geen herhaalde onderbrekingen.', 'Ni signal faible ni coupures répétées.', 'Né segnali deboli né interruzioni ripetute.', 'Ni señales débiles ni cortes repetidos.', 'Brak słabych sygnałów i powtarzających się przerw.'],
    ['Nur auffällige', 'Only noticeable ones', 'Alleen opvallende', 'Seulement ceux à surveiller', 'Solo quelli anomali', 'Solo los llamativos', 'Tylko wymagające uwagi'],
    ['Alle {0} Geräte anzeigen', 'Show all {0} devices', 'Alle {0} apparaten tonen', 'Afficher les {0} appareils', 'Mostra tutti i {0} dispositivi', 'Mostrar los {0} dispositivos', 'Pokaż wszystkie urządzenia ({0})'],
    ['Anschluss und Zugangspunkte sind unauffällig', 'Line and access points look fine', 'Aansluiting en toegangspunten zijn in orde', 'Ligne et points d\'accès sans anomalie', 'Linea e punti di accesso regolari', 'Línea y puntos de acceso sin incidencias', 'Łącze i punkty dostępowe bez uwag'],
    ['Keine gehäuften Ausfälle, keine Schwäche an der Leitung.', 'No clustered outages, no weakness on the line.', 'Geen opeenhoping van uitval, geen zwakte op de lijn.', 'Pas de pannes groupées, pas de faiblesse sur la ligne.', 'Nessun guasto ricorrente, nessuna debolezza sulla linea.', 'Sin caídas acumuladas ni debilidades en la línea.', 'Brak nagromadzonych awarii i słabości linii.'],
    ['{0} mit schwachem Signal', '{0} with a weak signal', '{0} met zwak signaal', '{0} avec un signal faible', '{0} con segnale debole', '{0} con señal débil', '{0} ze słabym sygnałem'],
    ['Keine Mesh-Informationen vorhanden.', 'No mesh information available.', 'Geen mesh-informatie beschikbaar.', 'Aucune information Mesh disponible.', 'Nessuna informazione Mesh disponibile.', 'No hay información Mesh.', 'Brak informacji Mesh.'],
    ['Aussetzer nach Uhrzeit', 'Dropouts by time of day', 'Onderbrekingen per tijdstip', 'Coupures selon l\'heure', 'Interruzioni per ora del giorno', 'Cortes por hora del día', 'Przerwy według pory dnia'],
    ['0 Uhr', '0:00', '0 uur', '0 h', 'Ore 0', '0 h', '0:00'],
    ['{0} bis {1} Uhr: {2}', '{0}:00 to {1}:00: {2}', '{0} tot {1} uur: {2}', '{0} h à {1} h : {2}', 'dalle {0} alle {1}: {2}', 'de {0} a {1} h: {2}', '{0}:00 do {1}:00: {2}'],
    ['Die meisten Aussetzer liegen zwischen {0} und {1} Uhr ({2} von {3}).', 'Most dropouts happen between {0}:00 and {1}:00 ({2} of {3}).', 'De meeste onderbrekingen vallen tussen {0} en {1} uur ({2} van {3}).', 'La plupart des coupures ont lieu entre {0} h et {1} h ({2} sur {3}).', 'La maggior parte delle interruzioni avviene tra le {0} e le {1} ({2} su {3}).', 'La mayoría de los cortes ocurre entre las {0} y las {1} h ({2} de {3}).', 'Najwięcej przerw przypada między {0}:00 a {1}:00 ({2} z {3}).'],
    ['{0} Aussetzer, über den Tag verteilt. Ein festes Zeitmuster ist nicht zu erkennen.', '{0} dropouts spread over the day. There is no clear time pattern.', '{0} onderbrekingen, verspreid over de dag. Een vast tijdpatroon is niet te zien.', '{0} coupures réparties sur la journée. Aucun schéma horaire net.', '{0} interruzioni distribuite nella giornata. Nessuno schema orario evidente.', '{0} cortes repartidos a lo largo del día. No se aprecia un patrón horario.', 'Liczba przerw: {0}, rozłożone w ciągu dnia. Nie widać stałego wzorca.'],
    ['Keine Aussetzer im Zeitraum', 'No dropouts in this period', 'Geen onderbrekingen in deze periode', 'Aucune coupure sur la période', 'Nessuna interruzione nel periodo', 'Sin cortes en el periodo', 'Brak przerw w tym okresie'],
    ['Für ein Zeitmuster gibt es nichts auszuwerten.', 'There is nothing to analyse for a time pattern.', 'Er is niets te analyseren voor een tijdpatroon.', 'Rien à analyser pour un schéma horaire.', 'Non c\'è nulla da analizzare per uno schema orario.', 'No hay nada que analizar para un patrón horario.', 'Nie ma czego analizować pod kątem wzorca czasowego.'],
    ['Als Aussetzer zählt, wenn ein Gerät weniger als {0} Minuten offline war. Ganz kurze Unterbrechungen sieht Home Assistant nicht.', 'A dropout is counted when a device was offline for less than {0} minutes. Home Assistant does not see very brief interruptions.', 'Als onderbreking telt wanneer een apparaat korter dan {0} minuten offline was. Heel korte onderbrekingen ziet Home Assistant niet.', 'Une coupure est comptée quand un appareil a été hors ligne moins de {0} minutes. Home Assistant ne voit pas les interruptions très brèves.', 'Conta come interruzione quando un dispositivo è rimasto offline per meno di {0} minuti. Home Assistant non vede interruzioni molto brevi.', 'Se cuenta como corte si un dispositivo estuvo desconectado menos de {0} minutos. Home Assistant no ve interrupciones muy breves.', 'Przerwa liczy się, gdy urządzenie było offline krócej niż {0} min. Bardzo krótkich przerw Home Assistant nie widzi.'],
    ['{0} ausgewertet', '{0} analysed', '{0} geanalyseerd', '{0} analysés', '{0} analizzati', '{0} analizados', 'Przeanalizowano: {0}'],
    ['schlecht', 'poor', 'slecht', 'mauvais', 'scarsi', 'malos', 'słabe'],
    ['beobachten', 'to watch', 'in de gaten houden', 'à surveiller', 'da osservare', 'a vigilar', 'do obserwacji'],
    ['stabil', 'stable', 'stabiel', 'stables', 'stabili', 'estables', 'stabilne'],
    ['ohne Signalwert', 'without signal value', 'zonder signaalwaarde', 'sans valeur de signal', 'senza valore di segnale', 'sin valor de señal', 'bez pomiaru sygnału'],
    ['Zugangspunkte', 'Access points', 'Toegangspunten', 'Points d\'accès', 'Punti di accesso', 'Puntos de acceso', 'Punkty dostępowe'],
    ['Uhrzeiten', 'Times', 'Tijdstippen', 'Horaires', 'Orari', 'Horas', 'Godziny'],
    ['<b>Für {0} fehlt die Signalstärke.</b> Einschalten kannst du sie in der Karte „Geräteverwaltung“ unter „Aufräumen“.', '<b>Signal strength is missing for {0}.</b> You can switch it on in the “Device management” card under “Clean up”.', '<b>Voor {0} ontbreekt de signaalsterkte.</b> Inschakelen kan in de kaart "Apparaatbeheer" onder "Opruimen".', '<b>L\'intensité du signal manque pour {0}.</b> Vous pouvez l\'activer dans la carte « Gestion des appareils » sous « Nettoyer ».', '<b>Per {0} manca l\'intensità del segnale.</b> Puoi attivarla nella scheda "Gestione dispositivi" in "Pulizia".', '<b>Falta la intensidad de señal de {0}.</b> Puedes activarla en la tarjeta «Gestión de dispositivos», en «Limpiar».', '<b>Brak siły sygnału dla {0}.</b> Włączysz ją w karcie „Zarządzanie urządzeniami” w zakładce „Porządki”.'],
    ['WLAN-Gerät', 'Wi-Fi device', 'wifi-apparaat', 'appareil Wi-Fi', 'dispositivo Wi-Fi', 'dispositivo wifi', 'urządzenie Wi-Fi'],
    ['WLAN-Geräte', 'Wi-Fi devices', 'wifi-apparaten', 'appareils Wi-Fi', 'dispositivi Wi-Fi', 'dispositivos wifi', 'urządzenia Wi-Fi^urządzeń Wi-Fi'],
    ['Aktivität', 'Activity', 'Activiteit', 'Activité', 'Attività', 'Actividad', 'Aktywność'],
    ['Automatische Neuverbindung', 'Automatic reconnect', 'Automatische herverbinding', 'Reconnexion automatique', 'Riconnessione automatica', 'Reconexión automática', 'Automatyczne ponowne połączenie'],
    ['Internet neu verbunden', 'Internet reconnected', 'Internet opnieuw verbonden', 'Internet reconnecté', 'Internet riconnesso', 'Internet reconectado', 'Internet połączony ponownie'],
    ['{0} Geräte gleichzeitig weg', '{0} devices gone at once', '{0} apparaten tegelijk weg', '{0} appareils disparus en même temps', '{0} dispositivi spariti insieme', '{0} dispositivos caídos a la vez', 'Urządzenia zniknęły jednocześnie: {0}'],
    ['{0} ist online', '{0} is online', '{0} is online', '{0} est en ligne', '{0} è online', '{0} está conectado', '{0} jest online'],
    ['{0} ist offline', '{0} is offline', '{0} is offline', '{0} est hors ligne', '{0} è offline', '{0} está desconectado', '{0} jest offline'],
    ['Geräte online', 'devices online', 'apparaten online', 'appareils en ligne', 'dispositivi online', 'dispositivos conectados', 'urządzeń online'],
    ['zwischen {0} und {1}', 'between {0} and {1}', 'tussen {0} en {1}', 'entre {0} et {1}', 'tra {0} e {1}', 'entre {0} y {1}', 'od {0} do {1}'],
    ['letzte 24 Stunden', 'last 24 hours', 'laatste 24 uur', 'dernières 24 heures', 'ultime 24 ore', 'últimas 24 horas', 'ostatnie 24 godziny'],
    ['{0} · seit {1}', '{0} · since {1}', '{0} · sinds {1}', '{0} · depuis {1}', '{0} · dal {1}', '{0} · desde {1}', '{0} · od {1}'],
    ['ohne Dauergeräte', 'without always-on devices', 'zonder apparaten die altijd aan staan', 'hors appareils toujours allumés', 'senza dispositivi sempre accesi', 'sin los siempre conectados', 'bez urządzeń stale włączonych'],
    ['Ereignisse', 'Events', 'Gebeurtenissen', 'Événements', 'Eventi', 'Eventos', 'Zdarzenia'],
    ['Keine Ereignisse.', 'No events.', 'Geen gebeurtenissen.', 'Aucun événement.', 'Nessun evento.', 'Sin eventos.', 'Brak zdarzeń.'],
    ['Gäste-WLAN QR-Code', 'Guest Wi-Fi QR code', 'QR-code gastnetwerk', 'QR code du Wi-Fi invité', 'Codice QR Wi-Fi ospiti', 'Código QR del wifi de invitados', 'Kod QR Wi-Fi dla gości'],
    ['Internetzugang', 'Internet access', 'Internettoegang', 'Accès à Internet', 'Accesso a Internet', 'Acceso a Internet', 'Dostęp do internetu'],
    ['Portfreigaben', 'Port forwarding', 'Poortvrijgaven', 'Partages de ports', 'Porte aperte', 'Puertos abiertos', 'Udostępnione porty'],
    ['Rufumleitungen', 'Call diversions', 'Oproepomleidingen', 'Renvois d\'appel', 'Deviazioni di chiamata', 'Desvíos de llamada', 'Przekierowania połączeń'],
    ['Anrufen', 'Call', 'Bellen', 'Appeler', 'Chiama', 'Llamar', 'Zadzwoń'],
    ['Gäste-Passwort', 'Guest password', 'Gastwachtwoord', 'Mot de passe invité', 'Password ospiti', 'Contraseña de invitados', 'Hasło dla gości'],
    ['Gilt für das Gäste-WLAN deiner FRITZ!Box', 'Applies to the guest Wi-Fi of your FRITZ!Box', 'Geldt voor het gastnetwerk van je FRITZ!Box', 'Pour le Wi-Fi invité de votre FRITZ!Box', 'Vale per il Wi-Fi ospiti del tuo FRITZ!Box', 'Para el wifi de invitados de tu FRITZ!Box', 'Dotyczy Wi-Fi dla gości w FRITZ!Box'],
    ['<b>Passwort geändert.</b> {0}', '<b>Password changed.</b> {0}', '<b>Wachtwoord gewijzigd.</b> {0}', '<b>Mot de passe modifié.</b> {0}', '<b>Password modificata.</b> {0}', '<b>Contraseña cambiada.</b> {0}', '<b>Hasło zmienione.</b> {0}'],
    ['Das neue Passwort steckt im QR-Code für Gäste. Er wird kurz danach aktualisiert.', 'The new password is in the QR code for guests, which updates shortly.', 'Het nieuwe wachtwoord zit in de QR-code voor gasten. Die wordt kort daarna bijgewerkt.', 'Le nouveau mot de passe se trouve dans le QR code invité, actualisé peu après.', 'La nuova password è nel codice QR per ospiti, che si aggiorna a breve.', 'La nueva contraseña está en el código QR para invitados, que se actualiza en breve.', 'Nowe hasło jest w kodzie QR dla gości, który wkrótce się odświeży.'],
    ['Verbundene Gäste müssen es neu eingeben.', 'Connected guests have to enter it again.', 'Verbonden gasten moeten het opnieuw invoeren.', 'Les invités connectés devront le saisir à nouveau.', 'Gli ospiti connessi devono reinserirla.', 'Los invitados conectados tendrán que introducirla de nuevo.', 'Połączeni goście muszą wpisać je ponownie.'],
    ['Neues Passwort, 8 bis 63 Zeichen', 'New password, 8 to 63 characters', 'Nieuw wachtwoord, 8 tot 63 tekens', 'Nouveau mot de passe, 8 à 63 caractères', 'Nuova password, da 8 a 63 caratteri', 'Nueva contraseña, de 8 a 63 caracteres', 'Nowe hasło, 8 do 63 znaków'],
    ['Neues Gäste-Passwort', 'New guest password', 'Nieuw gastwachtwoord', 'Nouveau mot de passe invité', 'Nuova password ospiti', 'Nueva contraseña de invitados', 'Nowe hasło dla gości'],
    ['Übernehmen', 'Apply', 'Overnemen', 'Appliquer', 'Applica', 'Aplicar', 'Zastosuj'],
    ['Wirklich ändern?', 'Really change it?', 'Echt wijzigen?', 'Vraiment modifier ?', 'Modificare davvero?', '¿Cambiarla de verdad?', 'Na pewno zmienić?'],
    ['Zufällig erzeugen', 'Generate randomly', 'Willekeurig genereren', 'Générer au hasard', 'Genera casualmente', 'Generar al azar', 'Wygeneruj losowe'],
    ['Wirklich ersetzen?', 'Really replace it?', 'Echt vervangen?', 'Vraiment remplacer ?', 'Sostituire davvero?', '¿Sustituirla de verdad?', 'Na pewno zastąpić?'],
    ['Das bisherige Passwort gilt danach nicht mehr.', 'The current password will no longer work afterwards.', 'Het huidige wachtwoord geldt daarna niet meer.', 'Le mot de passe actuel ne sera plus valable ensuite.', 'La password attuale non sarà più valida.', 'La contraseña actual dejará de ser válida.', 'Dotychczasowe hasło przestanie działać.'],
    ['Rufnummer, auch intern', 'Phone number, internal ones too', 'Telefoonnummer, ook intern', 'Numéro, interne aussi', 'Numero, anche interno', 'Número, también interno', 'Numer, także wewnętrzny'],
    ['Sekunden', 'Seconds', 'Seconden', 'Secondes', 'Secondi', 'Segundos', 'Sekundy'],
    ['Nummer anrufen', 'Call a number', 'Nummer bellen', 'Appeler un numéro', 'Chiama un numero', 'Llamar a un número', 'Zadzwoń pod numer'],
    ['Zum Beispiel ein eigenes Telefon klingeln lassen', 'For example to make one of your own phones ring', 'Bijvoorbeeld om een eigen telefoon te laten overgaan', 'Par exemple pour faire sonner un de vos téléphones', 'Ad esempio per far squillare un tuo telefono', 'Por ejemplo, para que suene uno de tus teléfonos', 'Na przykład, aby zadzwonił własny telefon'],
    ['Wirklich anrufen?', 'Really call?', 'Echt bellen?', 'Vraiment appeler ?', 'Chiamare davvero?', '¿Llamar de verdad?', 'Na pewno zadzwonić?'],
    ['Dafür muss in der FRITZ!Box die Wählhilfe eingeschaltet und ein Telefon dafür ausgewählt sein. Für Anrufe nach draußen können Kosten entstehen.', 'Click to dial must be enabled in the FRITZ!Box with a telephone selected for it. External calls may incur costs.', 'Daarvoor moet in de FRITZ!Box de kieshulp zijn ingeschakeld en een telefoon zijn gekozen. Externe gesprekken kunnen kosten veroorzaken.', 'L\'aide à la numérotation doit être activée dans la FRITZ!Box, avec un téléphone sélectionné. Les appels externes peuvent être payants.', 'Nel FRITZ!Box deve essere attivo l\'aiuto alla composizione con un telefono selezionato. Le chiamate esterne possono avere un costo.', 'La ayuda de marcación debe estar activada en la FRITZ!Box con un teléfono seleccionado. Las llamadas externas pueden tener coste.', 'W FRITZ!Box musi być włączona pomoc w wybieraniu numeru i wskazany telefon. Połączenia zewnętrzne mogą być płatne.'],
    ['Das Passwort braucht 8 bis 63 Zeichen.', 'The password needs 8 to 63 characters.', 'Het wachtwoord moet 8 tot 63 tekens hebben.', 'Le mot de passe doit comporter 8 à 63 caractères.', 'La password deve avere da 8 a 63 caratteri.', 'La contraseña debe tener de 8 a 63 caracteres.', 'Hasło musi mieć od 8 do 63 znaków.'],
    ['Bitte eine gültige Rufnummer eingeben.', 'Please enter a valid phone number.', 'Voer een geldig telefoonnummer in.', 'Saisissez un numéro valide.', 'Inserisci un numero valido.', 'Introduce un número válido.', 'Wpisz prawidłowy numer.'],
    ['Bitte 1 bis 300 Sekunden eingeben.', 'Please enter 1 to 300 seconds.', 'Voer 1 tot 300 seconden in.', 'Saisissez 1 à 300 secondes.', 'Inserisci da 1 a 300 secondi.', 'Introduce de 1 a 300 segundos.', 'Wpisz od 1 do 300 sekund.'],
    ['Funkstandard unbekannt', 'Unknown Wi-Fi standard', 'Wifi-standaard onbekend', 'Norme Wi-Fi inconnue', 'Standard Wi-Fi sconosciuto', 'Estándar wifi desconocido', 'Nieznany standard Wi-Fi'],
    ['MAC-Filter {0}', 'MAC filter {0}', 'MAC-filter {0}', 'Filtre MAC {0}', 'Filtro MAC {0}', 'Filtro MAC {0}', 'Filtr MAC: {0}'],
    ['aktiv', 'on', 'actief', 'activé', 'attivo', 'activado', 'włączony'],
    ['aus', 'off', 'uit', 'désactivé', 'disattivato', 'desactivado', 'wyłączony'],
    ['unbekannt', 'unknown', 'onbekend', 'inconnu', 'sconosciuto', 'desconocido', 'nieznany'],
    ['Gerät suchen', 'Search device', 'Apparaat zoeken', 'Rechercher un appareil', 'Cerca dispositivo', 'Buscar dispositivo', 'Szukaj urządzenia'],
    ['Gerät gesperrt', 'device blocked', 'apparaat geblokkeerd', 'appareil bloqué', 'dispositivo bloccato', 'dispositivo bloqueado', 'urządzenie zablokowane'],
    ['Geräte gesperrt', 'devices blocked', 'apparaten geblokkeerd', 'appareils bloqués', 'dispositivi bloccati', 'dispositivos bloqueados', 'urządzenia zablokowane^urządzeń zablokowanych'],
    ['niemand gesperrt', 'nobody blocked', 'niemand geblokkeerd', 'personne n\'est bloqué', 'nessuno bloccato', 'nadie bloqueado', 'nikt nie jest zablokowany'],
    ['Anrufe an {0}', 'Calls to {0}', 'Oproepen naar {0}', 'Appels vers {0}', 'Chiamate a {0}', 'Llamadas a {0}', 'Połączenia na {0}'],
    ['an {0}', 'to {0}', 'naar {0}', 'vers {0}', 'a {0}', 'a {0}', 'na {0}'],
    ['Gäste-Passwort ändern', 'Change guest password', 'Gastwachtwoord wijzigen', 'Modifier le mot de passe invité', 'Cambia password ospiti', 'Cambiar contraseña de invitados', 'Zmień hasło dla gości'],
    ['Telefon', 'Phone', 'Telefoon', 'Téléphone', 'Telefono', 'Teléfono', 'Telefon'],
    ['Die FRITZ!Box ruft eine Nummer an und legt nach der gewählten Zeit auf.', 'The FRITZ!Box calls a number and hangs up after the chosen time.', 'De FRITZ!Box belt een nummer en hangt na de gekozen tijd op.', 'La FRITZ!Box appelle un numéro et raccroche après la durée choisie.', 'Il FRITZ!Box chiama un numero e riaggancia dopo il tempo scelto.', 'La FRITZ!Box llama a un número y cuelga tras el tiempo elegido.', 'FRITZ!Box dzwoni pod numer i rozłącza się po wybranym czasie.'],
    ['QR-Code für Gäste', 'QR code for guests', 'QR-code voor gasten', 'QR code pour les invités', 'Codice QR per ospiti', 'Código QR para invitados', 'Kod QR dla gości'],
    ['QR-Code für das Gäste-WLAN', 'QR code for the guest Wi-Fi', 'QR-code voor het gastnetwerk', 'QR code du Wi-Fi invité', 'Codice QR per il Wi-Fi ospiti', 'Código QR del wifi de invitados', 'Kod QR do Wi-Fi dla gości'],
    ['Steuerung', 'Controls', 'Bediening', 'Commandes', 'Controlli', 'Controles', 'Sterowanie'],
    ['Keine schaltbaren Entitäten gefunden.', 'No switchable entities found.', 'Geen schakelbare entiteiten gevonden.', 'Aucune entité commutable trouvée.', 'Nessuna entità commutabile trovata.', 'No hay entidades que se puedan activar.', 'Nie znaleziono przełączanych encji.'],
    ['Box und Repeater', 'Box and repeaters', 'Box en repeaters', 'Box et répéteurs', 'Box e ripetitori', 'Box y repetidores', 'Box i repeatery'],
    ['Update', 'update', 'update', 'mise à jour', 'aggiornamento', 'actualización', 'aktualizacja'],
    ['Updates', 'updates', 'updates', 'mises à jour', 'aggiornamenti', 'actualizaciones', 'aktualizacje^aktualizacji'],
    ['Aktuell', 'Up to date', 'Actueel', 'À jour', 'Aggiornato', 'Al día', 'Aktualne'],
    ['{0} verfügbar', '{0} available', '{0} beschikbaar', '{0} disponible', '{0} disponibile', '{0} disponible', 'dostępna {0}'],
    ['Läuft seit', 'Running for', 'Actief sinds', 'En marche depuis', 'Attivo da', 'En marcha desde hace', 'Działa od'],
    ['Angebunden über', 'Linked via', 'Verbonden via', 'Relié via', 'Collegato tramite', 'Enlazado por', 'Połączony przez'],
    ['WLAN-Kanäle', 'Wi-Fi channels', 'Wifi-kanalen', 'Canaux Wi-Fi', 'Canali Wi-Fi', 'Canales wifi', 'Kanały Wi-Fi'],
    ['Update ansehen', 'View update', 'Update bekijken', 'Voir la mise à jour', 'Vedi aggiornamento', 'Ver actualización', 'Zobacz aktualizację'],
    ['Neu starten', 'Restart', 'Herstarten', 'Redémarrer', 'Riavvia', 'Reiniciar', 'Uruchom ponownie'],
    ['Jetzt neu starten?', 'Restart now?', 'Nu herstarten?', 'Redémarrer maintenant ?', 'Riavviare ora?', '¿Reiniciar ahora?', 'Uruchomić ponownie teraz?'],
    ['Oberfläche', 'Web interface', 'Webinterface', 'Interface', 'Interfaccia', 'Interfaz', 'Interfejs'],
    ['{0} von {1}', '{0} of {1}', '{0} van {1}', '{0} sur {1}', '{0} di {1}', '{0} de {1}', '{0} z {1}'],
    ['Entitäten werden geprüft …', 'Checking entities …', 'Entiteiten controleren …', 'Vérification des entités …', 'Verifica delle entità …', 'Comprobando entidades …', 'Sprawdzanie encji …'],
    ['Aufräumen können nur Benutzer mit Administratorrechten.', 'Only users with administrator rights can clean up.', 'Opruimen kan alleen met beheerdersrechten.', 'Seuls les administrateurs peuvent nettoyer.', 'Solo gli amministratori possono fare pulizia.', 'Solo los administradores pueden limpiar.', 'Porządki mogą robić tylko administratorzy.'],
    ['deaktiviert', 'disabled', 'uitgeschakeld', 'désactivés', 'disattivati', 'desactivados', 'wyłączono'],
    ['Entität', 'entity', 'entiteit', 'entité', 'entità', 'entidad', 'encja'],
    ['Entitäten', 'entities', 'entiteiten', 'entités', 'entità', 'entidades', 'encje^encji'],
    ['gelöscht', 'deleted', 'verwijderd', 'supprimés', 'eliminati', 'eliminados', 'usunięto'],
    ['Sensor', 'sensor', 'sensor', 'capteur', 'sensore', 'sensor', 'czujnik'],
    ['Sensoren', 'sensors', 'sensoren', 'capteurs', 'sensori', 'sensores', 'czujniki^czujników'],
    ['eingeschaltet', 'switched on', 'ingeschakeld', 'activés', 'attivati', 'activados', 'włączono'],
    ['<b>In Arbeit:</b> {0}', '<b>In progress:</b> {0}', '<b>Bezig:</b> {0}', '<b>En cours :</b> {0}', '<b>In corso:</b> {0}', '<b>En curso:</b> {0}', '<b>W toku:</b> {0}'],
    ['{0} nicht: {1}', '{0} failed: {1}', '{0} niet: {1}', '{0} en échec : {1}', '{0} non riusciti: {1}', '{0} con error: {1}', 'nieudane: {0}. {1}'],
    [' Home Assistant lädt die Integration in etwa 30 Sekunden neu.', ' Home Assistant reloads the integration in about 30 seconds.', ' Home Assistant herlaadt de integratie over ongeveer 30 seconden.', ' Home Assistant recharge l\'intégration dans environ 30 secondes.', ' Home Assistant ricarica l\'integrazione tra circa 30 secondi.', ' Home Assistant recarga la integración en unos 30 segundos.', ' Home Assistant przeładuje integrację za około 30 sekund.'],
    ['Lange nicht gesehen', 'Not seen for a long time', 'Lang niet gezien', 'Pas vus depuis longtemps', 'Non visti da tempo', 'Sin verse desde hace tiempo', 'Dawno niewidziane'],
    ['90 Tage', '90 days', '90 dagen', '90 jours', '90 giorni', '90 días', '90 dni'],
    ['kein Kontakt in den aufgezeichneten {0}', 'no contact in the recorded {0}', 'geen contact in de vastgelegde {0}', 'aucun contact sur les {0} enregistrés', 'nessun contatto nei {0} registrati', 'sin contacto en los {0} registrados', 'brak kontaktu w zapisanym okresie ({0})'],
    ['Tagen', 'days', 'dagen', 'jours', 'giorni', 'días', 'dni'],
    ['{0} deaktivieren', 'Disable {0}', '{0} uitschakelen', 'Désactiver {0}', 'Disattiva {0}', 'Desactivar {0}', 'Wyłącz {0}'],
    ['Deaktivieren', 'Disable', 'Uitschakelen', 'Désactiver', 'Disattiva', 'Desactivar', 'Wyłącz'],
    ['{0} wirklich deaktivieren?', 'Really disable {0}?', '{0} echt uitschakelen?', 'Vraiment désactiver {0} ?', 'Disattivare davvero {0}?', '¿Desactivar de verdad {0}?', 'Na pewno wyłączyć {0}?'],
    ['Keine auswählen', 'Select none', 'Niets selecteren', 'Ne rien sélectionner', 'Deseleziona tutti', 'No seleccionar ninguno', 'Odznacz wszystkie'],
    ['Alle auswählen', 'Select all', 'Alles selecteren', 'Tout sélectionner', 'Seleziona tutti', 'Seleccionar todos', 'Zaznacz wszystkie'],
    ['Kein Gerät ist so lange offline.', 'No device has been offline that long.', 'Geen apparaat is zo lang offline.', 'Aucun appareil n\'est hors ligne depuis si longtemps.', 'Nessun dispositivo è offline da così tanto.', 'Ningún dispositivo lleva tanto tiempo desconectado.', 'Żadne urządzenie nie jest offline tak długo.'],
    ['<b>Deaktivieren lässt sich rückgängig machen.</b> Das Gerät und seine Entitäten verschwinden aus Home Assistant. Endgültig löschst du es in der FRITZ!Box unter Heimnetz → Netzwerk. Home Assistant entfernt es danach von selbst.', '<b>Disabling can be undone.</b> The device and its entities disappear from Home Assistant. To delete it for good, remove it in the FRITZ!Box under Home Network → Network. Home Assistant then removes it by itself.', '<b>Uitschakelen kan ongedaan worden gemaakt.</b> Het apparaat en zijn entiteiten verdwijnen uit Home Assistant. Definitief verwijderen doe je in de FRITZ!Box onder Thuisnetwerk → Netwerk. Home Assistant verwijdert het daarna vanzelf.', '<b>La désactivation est réversible.</b> L\'appareil et ses entités disparaissent de Home Assistant. Pour le supprimer définitivement, retirez-le dans la FRITZ!Box sous Réseau domestique → Réseau. Home Assistant le supprime ensuite de lui-même.', '<b>La disattivazione è reversibile.</b> Il dispositivo e le sue entità spariscono da Home Assistant. Per eliminarlo del tutto, rimuovilo nel FRITZ!Box in Rete domestica → Rete. Home Assistant lo rimuove poi da solo.', '<b>Desactivar se puede deshacer.</b> El dispositivo y sus entidades desaparecen de Home Assistant. Para borrarlo del todo, elimínalo en la FRITZ!Box en Red doméstica → Red. Home Assistant lo quita después por sí solo.', '<b>Wyłączenie można cofnąć.</b> Urządzenie i jego encje znikają z Home Assistant. Na stałe usuniesz je w FRITZ!Box w menu Sieć domowa → Sieć. Home Assistant usunie je potem samodzielnie.'],
    ['FRITZ!Box öffnen', 'Open FRITZ!Box', 'FRITZ!Box openen', 'Ouvrir la FRITZ!Box', 'Apri FRITZ!Box', 'Abrir la FRITZ!Box', 'Otwórz FRITZ!Box'],
    ['Verwaiste Entitäten', 'Orphaned entities', 'Verweesde entiteiten', 'Entités orphelines', 'Entità orfane', 'Entidades huérfanas', 'Osierocone encje'],
    ['Keine gefunden.', 'None found.', 'Niets gevonden.', 'Aucune trouvée.', 'Nessuna trovata.', 'No se ha encontrado ninguna.', 'Nie znaleziono.'],
    ['{0} gerade ohne Daten. Das sieht nach einer Störung der Integration aus, deshalb ist Löschen gesperrt.', '{0} currently without data. This looks like a problem with the integration, so deleting is locked.', '{0} op dit moment zonder gegevens. Dat lijkt op een storing van de integratie, daarom is verwijderen geblokkeerd.', '{0} actuellement sans données. Cela ressemble à un problème de l\'intégration : la suppression est donc bloquée.', '{0} al momento senza dati. Sembra un problema dell\'integrazione, quindi l\'eliminazione è bloccata.', '{0} ahora sin datos. Parece un fallo de la integración, por eso está bloqueado el borrado.', '{0} obecnie bez danych. Wygląda to na problem z integracją, dlatego usuwanie jest zablokowane.'],
    ['Entität ist', 'entity is', 'entiteit is', 'entité est', 'entità è', 'entidad está', 'encja jest'],
    ['Entitäten sind', 'entities are', 'entiteiten zijn', 'entités sont', 'entità sono', 'entidades están', 'encje są^encji jest'],
    ['Die Integration liefert sie nicht mehr. Einstellungen dieser Entitäten gehen beim Löschen verloren.', 'The integration no longer provides them. Settings of these entities are lost when you delete them.', 'De integratie levert ze niet meer. Instellingen van deze entiteiten gaan bij het verwijderen verloren.', 'L\'intégration ne les fournit plus. Leurs réglages sont perdus à la suppression.', 'L\'integrazione non le fornisce più. Eliminandole si perdono le loro impostazioni.', 'La integración ya no las ofrece. Al borrarlas se pierden sus ajustes.', 'Integracja już ich nie dostarcza. Po usunięciu ich ustawienia przepadną.'],
    ['und {0} weitere', 'and {0} more', 'en {0} meer', 'et {0} autres', 'e altri {0}', 'y {0} más', 'i {0} więcej'],
    ['{0} löschen', 'Delete {0}', '{0} verwijderen', 'Supprimer {0}', 'Elimina {0}', 'Borrar {0}', 'Usuń {0}'],
    ['Endgültig löschen?', 'Delete permanently?', 'Definitief verwijderen?', 'Supprimer définitivement ?', 'Eliminare definitivamente?', '¿Borrar definitivamente?', 'Usunąć na stałe?'],
    ['Sensoren für die Analyse', 'Sensors for the analysis', 'Sensoren voor de analyse', 'Capteurs pour l\'analyse', 'Sensori per l\'analisi', 'Sensores para el análisis', 'Czujniki do analizy'],
    ['Signalstärke, Linkrate und Leitungswerte sind ab Werk ausgeschaltet. Ohne sie kann die Analyse nur Aussetzer bewerten. Mehr Sensoren bedeuten auch mehr Daten in der Datenbank.', 'Signal strength, link rate and line values are switched off by default. Without them the analysis can only rate dropouts. More sensors also mean more data in the database.', 'Signaalsterkte, linksnelheid en lijnwaarden zijn standaard uitgeschakeld. Zonder deze kan de analyse alleen onderbrekingen beoordelen. Meer sensoren betekenen ook meer gegevens in de database.', 'L\'intensité du signal, le débit de liaison et les valeurs de ligne sont désactivés par défaut. Sans eux, l\'analyse ne peut évaluer que les coupures. Plus de capteurs signifie aussi plus de données dans la base.', 'Intensità del segnale, velocità di collegamento e valori di linea sono disattivati di default. Senza, l\'analisi può valutare solo le interruzioni. Più sensori significano anche più dati nel database.', 'La intensidad de señal, la velocidad de enlace y los valores de línea están desactivados de fábrica. Sin ellos, el análisis solo puede valorar los cortes. Más sensores también implican más datos en la base de datos.', 'Siła sygnału, prędkość łącza i parametry linii są domyślnie wyłączone. Bez nich analiza ocenia tylko przerwy. Więcej czujników to także więcej danych w bazie.'],
    ['{0} einschalten', 'Switch on {0}', '{0} inschakelen', 'Activer {0}', 'Attiva {0}', 'Activar {0}', 'Włącz {0}'],
    ['{0} jetzt einschalten?', 'Switch on {0} now?', '{0} nu inschakelen?', 'Activer {0} maintenant ?', 'Attivare {0} ora?', '¿Activar {0} ahora?', 'Włączyć teraz {0}?'],
    ['Deaktivierte Geräte', 'Disabled devices', 'Uitgeschakelde apparaten', 'Appareils désactivés', 'Dispositivi disattivati', 'Dispositivos desactivados', 'Wyłączone urządzenia'],
    ['Zurückholen', 'Bring back', 'Terughalen', 'Rétablir', 'Ripristina', 'Recuperar', 'Przywróć'],
    ['Geräteverwaltung', 'Device management', 'Apparaatbeheer', 'Gestion des appareils', 'Gestione dispositivi', 'Gestión de dispositivos', 'Zarządzanie urządzeniami'],
    ['Zuletzt vor {0}', 'Last seen {0} ago', 'Laatst {0} geleden', 'Vu il y a {0}', 'Visto {0} fa', 'Visto hace {0}', 'Ostatnio {0} temu'],
    ['Namen ohne Aussage oder neu im Netz. Tippe ein Gerät an, um Hersteller, Zeiten und Zugangspunkte zu sehen. Benennst du es um oder markierst es als bekannt, verschwindet es hier.', 'Names that say nothing, or new on the network. Tap a device to see its manufacturer, times and access points. Rename it or mark it as known and it disappears from here.', 'Nietszeggende namen of nieuw in het netwerk. Tik op een apparaat om fabrikant, tijden en toegangspunten te zien. Hernoem het of markeer het als bekend, dan verdwijnt het hier.', 'Noms sans signification ou nouveaux sur le réseau. Touchez un appareil pour voir le fabricant, les horaires et les points d\'accès. Renommez-le ou marquez-le comme connu et il disparaît d\'ici.', 'Nomi poco chiari o nuovi in rete. Tocca un dispositivo per vedere produttore, orari e punti di accesso. Rinominalo o segnalo come conosciuto e sparirà da qui.', 'Nombres poco claros o nuevos en la red. Toca un dispositivo para ver fabricante, horas y puntos de acceso. Cámbiale el nombre o márcalo como conocido y desaparecerá de aquí.', 'Nic niemówiące nazwy lub nowe w sieci. Dotknij urządzenia, aby zobaczyć producenta, czasy i punkty dostępowe. Zmień nazwę lub oznacz jako znane, a zniknie stąd.'],
    ['Alle Geräte sind zugeordnet', 'All devices are assigned', 'Alle apparaten zijn toegewezen', 'Tous les appareils sont identifiés', 'Tutti i dispositivi sono assegnati', 'Todos los dispositivos están identificados', 'Wszystkie urządzenia są przypisane'],
    ['Neue oder namenlose Geräte tauchen hier automatisch auf.', 'New or nameless devices show up here automatically.', 'Nieuwe of naamloze apparaten verschijnen hier vanzelf.', 'Les appareils nouveaux ou sans nom apparaissent ici automatiquement.', 'I dispositivi nuovi o senza nome appaiono qui automaticamente.', 'Los dispositivos nuevos o sin nombre aparecen aquí automáticamente.', 'Nowe lub nienazwane urządzenia pojawiają się tu automatycznie.'],
    ['Name, Hersteller, IP oder MAC', 'Name, manufacturer, IP or MAC', 'Naam, fabrikant, IP of MAC', 'Nom, fabricant, IP ou MAC', 'Nome, produttore, IP o MAC', 'Nombre, fabricante, IP o MAC', 'Nazwa, producent, IP lub MAC'],
    ['Name', 'Name', 'Naam', 'Nom', 'Nome', 'Nombre', 'Nazwa'],
    ['Zuletzt', 'Last seen', 'Laatst', 'Récents', 'Recenti', 'Recientes', 'Ostatnio'],
    ['Kein Gerät passt zur Suche.', 'No device matches the search.', 'Geen apparaat past bij de zoekopdracht.', 'Aucun appareil ne correspond à la recherche.', 'Nessun dispositivo corrisponde alla ricerca.', 'Ningún dispositivo coincide con la búsqueda.', 'Żadne urządzenie nie pasuje do wyszukiwania.'],
    ['{0} im Netz, {1} noch unklar', '{0} on the network, {1} still unclear', '{0} in het netwerk, {1} nog onduidelijk', '{0} sur le réseau, {1} encore à identifier', '{0} in rete, {1} ancora da chiarire', '{0} en la red, {1} aún sin identificar', '{0} w sieci, do wyjaśnienia: {1}'],
    ['Unklar', 'Unclear', 'Onduidelijk', 'À identifier', 'Da chiarire', 'Sin identificar', 'Niejasne'],
    ['Aufräumen', 'Clean up', 'Opruimen', 'Nettoyer', 'Pulizia', 'Limpiar', 'Porządki'],
    ['Fest vergeben', 'Permanently assigned', 'Vast toegewezen', 'Attribuée en permanence', 'Assegnato in modo fisso', 'Asignada de forma fija', 'Przydzielony na stałe'],
    ['Reserviert', 'Reserved', 'Gereserveerd', 'Réservée', 'Riservato', 'Reservada', 'Zarezerwowany'],
    ['Ändert nur die Anzeige, nicht die FRITZ!Box', 'Only changes the display, not the FRITZ!Box', 'Wijzigt alleen de weergave, niet de FRITZ!Box', 'Modifie seulement l\'affichage, pas la FRITZ!Box', 'Cambia solo la visualizzazione, non il FRITZ!Box', 'Solo cambia la vista, no la FRITZ!Box', 'Zmienia tylko widok, nie FRITZ!Box'],
    ['Der Bereich ist im Editor dieser Karte festgelegt. Lösche ihn dort, um ihn hier zu ändern.', 'The range is set in this card\'s editor. Clear it there to change it here.', 'Het bereik is in de editor van deze kaart vastgelegd. Wis het daar om het hier te wijzigen.', 'La plage est définie dans l\'éditeur de cette carte. Effacez-la là-bas pour la modifier ici.', 'L\'intervallo è impostato nell\'editor di questa scheda. Cancellalo lì per modificarlo qui.', 'El rango está fijado en el editor de esta tarjeta. Bórralo allí para cambiarlo aquí.', 'Zakres ustawiono w edytorze tej karty. Usuń go tam, aby zmienić go tutaj.'],
    ['Von (letzte Zahl)', 'From (last number)', 'Van (laatste getal)', 'De (dernier nombre)', 'Da (ultimo numero)', 'Desde (último número)', 'Od (ostatnia liczba)'],
    ['Bis (letzte Zahl)', 'To (last number)', 'Tot (laatste getal)', 'À (dernier nombre)', 'A (ultimo numero)', 'Hasta (último número)', 'Do (ostatnia liczba)'],
    ['Speichern', 'Save', 'Opslaan', 'Enregistrer', 'Salva', 'Guardar', 'Zapisz'],
    ['Den echten Bereich zeigt die FRITZ!Box unter Heimnetz → Netzwerk → Netzwerkeinstellungen in den erweiterten Einstellungen bei IPv4.', 'The FRITZ!Box shows the actual range under Home Network → Network → Network Settings, in the additional settings for IPv4.', 'Het echte bereik staat in de FRITZ!Box onder Thuisnetwerk → Netwerk → Netwerkinstellingen, bij de uitgebreide instellingen voor IPv4.', 'La FRITZ!Box indique la plage réelle sous Réseau domestique → Réseau → Paramètres réseau, dans les paramètres avancés IPv4.', 'Il FRITZ!Box mostra l\'intervallo reale in Rete domestica → Rete → Impostazioni di rete, nelle impostazioni avanzate IPv4.', 'La FRITZ!Box muestra el rango real en Red doméstica → Red → Configuración de red, en los ajustes avanzados de IPv4.', 'Rzeczywisty zakres pokazuje FRITZ!Box w menu Sieć domowa → Sieć → Ustawienia sieciowe, w zaawansowanych ustawieniach IPv4.'],
    ['192.168.178.50 Drucker Büro&#10;.51 Kamera Garage', '192.168.178.50 Office printer&#10;.51 Garage camera', '192.168.178.50 Printer kantoor&#10;.51 Camera garage', '192.168.178.50 Imprimante bureau&#10;.51 Caméra garage', '192.168.178.50 Stampante ufficio&#10;.51 Telecamera garage', '192.168.178.50 Impresora oficina&#10;.51 Cámara garaje', '192.168.178.50 Drukarka biuro&#10;.51 Kamera garaż'],
    ['Adressen und Namen', 'Addresses and names', 'Adressen en namen', 'Adresses et noms', 'Indirizzi e nomi', 'Direcciones y nombres', 'Adresy i nazwy'],
    ['Feste IPs eintragen', 'Enter static IPs', 'Vaste IP\'s invoeren', 'Saisir des IP fixes', 'Inserisci IP fissi', 'Introducir IP fijas', 'Wpisz stałe IP'],
    ['Eine Adresse pro Zeile', 'One address per line', 'Eén adres per regel', 'Une adresse par ligne', 'Un indirizzo per riga', 'Una dirección por línea', 'Jeden adres w wierszu'],
    ['Du kannst die Liste aus der FRITZ!Box unter Heimnetz → Netzwerk kopieren und hier einfügen. MAC-Adressen werden dabei übersprungen. Kontrolliere danach die Namen.', 'You can copy the list from the FRITZ!Box under Home Network → Network and paste it here. MAC addresses are skipped. Check the names afterwards.', 'Je kunt de lijst uit de FRITZ!Box onder Thuisnetwerk → Netwerk kopiëren en hier plakken. MAC-adressen worden overgeslagen. Controleer daarna de namen.', 'Vous pouvez copier la liste de la FRITZ!Box sous Réseau domestique → Réseau et la coller ici. Les adresses MAC sont ignorées. Vérifiez ensuite les noms.', 'Puoi copiare l\'elenco dal FRITZ!Box in Rete domestica → Rete e incollarlo qui. Gli indirizzi MAC vengono saltati. Poi controlla i nomi.', 'Puedes copiar la lista de la FRITZ!Box en Red doméstica → Red y pegarla aquí. Las direcciones MAC se omiten. Revisa después los nombres.', 'Możesz skopiować listę z FRITZ!Box z menu Sieć domowa → Sieć i wkleić ją tutaj. Adresy MAC są pomijane. Potem sprawdź nazwy.'],
    ['FRITZ!Box oder Repeater', 'FRITZ!Box or repeater', 'FRITZ!Box of repeater', 'FRITZ!Box ou répéteur', 'FRITZ!Box o ripetitore', 'FRITZ!Box o repetidor', 'FRITZ!Box lub repeater'],
    ['von dir eingetragen', 'entered by you', 'door jou ingevoerd', 'saisi par vous', 'inserito da te', 'introducida por ti', 'wpisane przez ciebie'],
    ['in Home Assistant deaktiviert, letzte bekannte Adresse', 'disabled in Home Assistant, last known address', 'uitgeschakeld in Home Assistant, laatst bekende adres', 'désactivé dans Home Assistant, dernière adresse connue', 'disattivato in Home Assistant, ultimo indirizzo noto', 'desactivado en Home Assistant, última dirección conocida', 'wyłączone w Home Assistant, ostatni znany adres'],
    ['offline, letzte bekannte Adresse', 'offline, last known address', 'offline, laatst bekende adres', 'hors ligne, dernière adresse connue', 'offline, ultimo indirizzo noto', 'desconectado, última dirección conocida', 'offline, ostatni znany adres'],
    ['Eintrag entfernen', 'Remove entry', 'Vermelding verwijderen', 'Supprimer l\'entrée', 'Rimuovi voce', 'Quitar entrada', 'Usuń wpis'],
    ['{0} Ist sie in der FRITZ!Box schon fest vergeben, trage sie hier ein.', '{0} If it is already permanently assigned in the FRITZ!Box, enter it here.', '{0} Is het in de FRITZ!Box al vast toegewezen, voer het dan hier in.', '{0} Si elle est déjà attribuée en permanence dans la FRITZ!Box, saisissez-la ici.', '{0} Se nel FRITZ!Box è già assegnato in modo fisso, inseriscilo qui.', '{0} Si ya está asignada de forma fija en la FRITZ!Box, introdúcela aquí.', '{0} Jeśli w FRITZ!Box jest już przydzielony na stałe, wpisz go tutaj.'],
    ['Gerätename', 'Device name', 'Apparaatnaam', 'Nom de l\'appareil', 'Nome del dispositivo', 'Nombre del dispositivo', 'Nazwa urządzenia'],
    ['Als vergeben eintragen', 'Enter as assigned', 'Als toegewezen invoeren', 'Marquer comme attribuée', 'Inserisci come assegnato', 'Marcar como asignada', 'Wpisz jako przydzielony'],
    ['frei', 'free', 'vrij', 'libre', 'libero', 'libre', 'wolny'],
    ['frei, außerhalb des DHCP-Bereichs', 'free, outside the DHCP range', 'vrij, buiten het DHCP-bereik', 'libre, hors de la plage DHCP', 'libero, fuori dall\'intervallo DHCP', 'libre, fuera del rango DHCP', 'wolny, poza zakresem DHCP'],
    ['Die FRITZ!Box kann diese Adresse jederzeit automatisch vergeben.', 'The FRITZ!Box can assign this address automatically at any time.', 'De FRITZ!Box kan dit adres op elk moment automatisch toewijzen.', 'La FRITZ!Box peut attribuer cette adresse automatiquement à tout moment.', 'Il FRITZ!Box può assegnare questo indirizzo automaticamente in qualsiasi momento.', 'La FRITZ!Box puede asignar esta dirección automáticamente en cualquier momento.', 'FRITZ!Box może w każdej chwili przydzielić ten adres automatycznie.'],
    ['Kein bekanntes Gerät nutzt diese Adresse.', 'No known device uses this address.', 'Geen bekend apparaat gebruikt dit adres.', 'Aucun appareil connu n\'utilise cette adresse.', 'Nessun dispositivo noto usa questo indirizzo.', 'Ningún dispositivo conocido usa esta dirección.', 'Żadne znane urządzenie nie używa tego adresu.'],
    ['Oder einem Gerät zuordnen', 'Or assign it to a device', 'Of aan een apparaat toewijzen', 'Ou l\'associer à un appareil', 'Oppure assegnalo a un dispositivo', 'O asígnala a un dispositivo', 'Albo przypisz do urządzenia'],
    ['Diese Geräte kennt die FRITZ!Box, meldet aber keine Adresse.', 'The FRITZ!Box knows these devices but reports no address.', 'De FRITZ!Box kent deze apparaten, maar meldt geen adres.', 'La FRITZ!Box connaît ces appareils mais n\'indique pas d\'adresse.', 'Il FRITZ!Box conosce questi dispositivi ma non comunica un indirizzo.', 'La FRITZ!Box conoce estos dispositivos, pero no indica su dirección.', 'FRITZ!Box zna te urządzenia, ale nie podaje adresu.'],
    [', offline', ', offline', ', offline', ', hors ligne', ', offline', ', desconectado', ', offline'],
    ['letzte bekannte Adresse', 'last known address', 'laatst bekende adres', 'dernière adresse connue', 'ultimo indirizzo noto', 'última dirección conocida', 'ostatni znany adres'],
    ['feste IP, ', 'static IP, ', 'vast IP, ', 'IP fixe, ', 'IP fisso, ', 'IP fija, ', 'stały IP, '],
    [', zuletzt vor {0}', ', last seen {0} ago', ', laatst {0} geleden', ', vu il y a {0}', ', visto {0} fa', ', visto hace {0}', ', ostatnio {0} temu'],
    ['feste IP', 'static IP', 'vast IP', 'IP fixe', 'IP fisso', 'IP fija', 'stały IP'],
    ['dynamisch', 'dynamic', 'dynamisch', 'dynamique', 'dinamico', 'dinámica', 'dynamiczny'],
    ['Doppelt vergeben, auch', 'Assigned twice, also', 'Dubbel toegewezen, ook', 'Attribuée deux fois, aussi', 'Assegnato due volte, anche', 'Asignada dos veces, también', 'Przydzielony podwójnie, także'],
    ['auch eingetragen', 'also listed', 'ook vermeld', 'également inscrits', 'presente anche', 'también figura', 'wpisane także'],
    ['{0}: feste IP', '{0}: static IP', '{0}: vast IP', '{0} : IP fixe', '{0}: IP fisso', '{0}: IP fija', '{0}: stały IP'],
    ['Markierung „Feste IP“ entfernen', 'Remove “Static IP” mark', 'Markering "Vast IP" verwijderen', 'Retirer le marquage « IP fixe »', 'Rimuovi contrassegno "IP fisso"', 'Quitar la marca «IP fija»', 'Usuń oznaczenie „Stały IP”'],
    ['{0} · {1} frei', '{0} · {1} free', '{0} · {1} vrij', '{0} · {1} libres', '{0} · {1} liberi', '{0} · {1} libres', '{0} · wolne: {1}'],
    ['{0} bis {1}', '{0} to {1}', '{0} tot {1}', '{0} à {1}', '{0} a {1}', '{0} a {1}', '{0} do {1}'],
    ['{0} von {1} frei', '{0} of {1} free', '{0} van {1} vrij', '{0} sur {1} libres', '{0} su {1} liberi', '{0} de {1} libres', 'wolne {0} z {1}'],
    ['Vor dem DHCP-Bereich', 'Before the DHCP range', 'Vóór het DHCP-bereik', 'Avant la plage DHCP', 'Prima dell\'intervallo DHCP', 'Antes del rango DHCP', 'Przed zakresem DHCP'],
    ['DHCP-Bereich {0} bis {1}', 'DHCP range {0} to {1}', 'DHCP-bereik {0} tot {1}', 'Plage DHCP {0} à {1}', 'Intervallo DHCP da {0} a {1}', 'Rango DHCP {0} a {1}', 'Zakres DHCP {0} do {1}'],
    ['Nach dem DHCP-Bereich', 'After the DHCP range', 'Na het DHCP-bereik', 'Après la plage DHCP', 'Dopo l\'intervallo DHCP', 'Después del rango DHCP', 'Za zakresem DHCP'],
    ['Alle Adressen', 'All addresses', 'Alle adressen', 'Toutes les adresses', 'Tutti gli indirizzi', 'Todas las direcciones', 'Wszystkie adresy'],
    ['Belegungsplan', 'Address map', 'Adressenoverzicht', 'Plan d\'adressage', 'Mappa degli indirizzi', 'Mapa de direcciones', 'Mapa adresów'],
    ['DHCP-Bereich ändern', 'Change DHCP range', 'DHCP-bereik wijzigen', 'Modifier la plage DHCP', 'Modifica intervallo DHCP', 'Cambiar rango DHCP', 'Zmień zakres DHCP'],
    ['Tippe auf eine Adresse, um das Gerät zu sehen oder sie als vergeben einzutragen.', 'Tap an address to see the device or to enter it as assigned.', 'Tik op een adres om het apparaat te zien of het als toegewezen in te voeren.', 'Touchez une adresse pour voir l\'appareil ou la marquer comme attribuée.', 'Tocca un indirizzo per vedere il dispositivo o segnarlo come assegnato.', 'Toca una dirección para ver el dispositivo o marcarla como asignada.', 'Dotknij adresu, aby zobaczyć urządzenie lub wpisać go jako przydzielony.'],
    ['Belegung im Einzelnen', 'Addresses in detail', 'Adressen in detail', 'Adresses en détail', 'Indirizzi in dettaglio', 'Direcciones en detalle', 'Adresy szczegółowo'],
    ['Name, IP, MAC oder Hersteller', 'Name, IP, MAC or manufacturer', 'Naam, IP, MAC of fabrikant', 'Nom, IP, MAC ou fabricant', 'Nome, IP, MAC o produttore', 'Nombre, IP, MAC o fabricante', 'Nazwa, IP, MAC lub producent'],
    ['IP-Adressen durchsuchen', 'Search IP addresses', 'IP-adressen doorzoeken', 'Rechercher des adresses IP', 'Cerca indirizzi IP', 'Buscar direcciones IP', 'Szukaj adresów IP'],
    ['Netz {0}.0', 'Network {0}.0', 'Netwerk {0}.0', 'Réseau {0}.0', 'Rete {0}.0', 'Red {0}.0', 'Sieć {0}.0'],
    ['Vergeben', 'Assigned', 'Toegewezen', 'Attribuées', 'Assegnati', 'Asignadas', 'Przydzielone'],
    ['{0} online, {1} offline', '{0} online, {1} offline', '{0} online, {1} offline', '{0} en ligne, {1} hors ligne', '{0} online, {1} offline', '{0} conectadas, {1} desconectadas', '{0} online, {1} offline'],
    ['{0} Adressen', '{0} addresses', '{0} adressen', '{0} adresses', '{0} indirizzi', '{0} direcciones', 'Adresy: {0}'],
    ['Werkseinstellung angenommen', 'Factory setting assumed', 'Fabrieksinstelling aangenomen', 'Réglage d\'usine supposé', 'Impostazione di fabbrica presunta', 'Se supone el ajuste de fábrica', 'Przyjęto ustawienie fabryczne'],
    ['Frei im DHCP-Bereich', 'Free in the DHCP range', 'Vrij in het DHCP-bereik', 'Libres dans la plage DHCP', 'Liberi nell\'intervallo DHCP', 'Libres en el rango DHCP', 'Wolne w zakresie DHCP'],
    ['{0} % belegt', '{0} % used', '{0} % bezet', '{0} % occupés', '{0} % occupato', '{0} % ocupado', '{0} % zajęte'],
    ['Frei für feste IPs', 'Free for static IPs', 'Vrij voor vaste IP\'s', 'Libres pour des IP fixes', 'Liberi per IP fissi', 'Libres para IP fijas', 'Wolne dla stałych IP'],
    ['nächste freie: {0}.{1}', 'next free: {0}.{1}', 'volgende vrije: {0}.{1}', 'prochaine libre : {0}.{1}', 'prossimo libero: {0}.{1}', 'siguiente libre: {0}.{1}', 'następny wolny: {0}.{1}'],
    ['außerhalb des DHCP-Bereichs', 'outside the DHCP range', 'buiten het DHCP-bereik', 'hors de la plage DHCP', 'fuori dall\'intervallo DHCP', 'fuera del rango DHCP', 'poza zakresem DHCP'],
    ['Frei', 'Free', 'Vrij', 'Libres', 'Liberi', 'Libres', 'Wolne'],
    ['{0} ohne gemeldete IP', '{0} without a reported IP', '{0} zonder gemeld IP', '{0} sans IP signalée', '{0} senza IP comunicato', '{0} sin IP comunicada', '{0} bez podanego IP'],
    ['{0}{1}. {2} unten fälschlich als frei erscheinen. Tippe auf die passende Adresse und ordne das Gerät zu.', '{0}{1}. {2} wrongly appear as free below. Tap the right address and assign the device.', '{0}{1}. {2} hieronder ten onrechte als vrij verschijnen. Tik op het juiste adres en wijs het apparaat toe.', '{0}{1}. {2} apparaître à tort comme libres ci-dessous. Touchez la bonne adresse et associez l\'appareil.', '{0}{1}. {2} apparire per errore come liberi qui sotto. Tocca l\'indirizzo giusto e assegna il dispositivo.', '{0}{1}. {2} aparecer abajo como libres por error. Toca la dirección correcta y asigna el dispositivo.', '{0}{1}. {2} poniżej błędnie wyglądać na wolne. Dotknij właściwego adresu i przypisz urządzenie.'],
    ['Die Adresse kann', 'The address may', 'Het adres kan', 'L\'adresse peut', 'L\'indirizzo può', 'La dirección puede', 'Adres może'],
    ['Die Adressen können', 'The addresses may', 'De adressen kunnen', 'Les adresses peuvent', 'Gli indirizzi possono', 'Las direcciones pueden', 'Adresy mogą'],
    ['{0}.{1} ist doppelt vergeben', '{0}.{1} is assigned twice', '{0}.{1} is dubbel toegewezen', '{0}.{1} est attribuée deux fois', '{0}.{1} è assegnato due volte', '{0}.{1} está asignada dos veces', '{0}.{1} przydzielono podwójnie'],
    ['{0} nutzen dieselbe Adresse. Gib einem der Geräte eine andere.', '{0} use the same address. Give one of the devices a different one.', '{0} gebruiken hetzelfde adres. Geef een van de apparaten een ander.', '{0} utilisent la même adresse. Donnez-en une autre à l\'un des appareils.', '{0} usano lo stesso indirizzo. Assegnane un altro a uno dei dispositivi.', '{0} usan la misma dirección. Asigna otra a uno de los dispositivos.', '{0} używają tego samego adresu. Nadaj jednemu z urządzeń inny.'],
    ['Der DHCP-Bereich ist zu {0} % belegt', 'The DHCP range is {0} % full', 'Het DHCP-bereik is voor {0} % bezet', 'La plage DHCP est occupée à {0} %', 'L\'intervallo DHCP è occupato al {0} %', 'El rango DHCP está ocupado al {0} %', 'Zakres DHCP jest zajęty w {0} %'],
    ['Neue Geräte bekommen bald keine Adresse mehr. Vergrößere den Bereich oder räume alte Geräte auf.', 'New devices will soon get no address. Enlarge the range or clean up old devices.', 'Nieuwe apparaten krijgen binnenkort geen adres meer. Vergroot het bereik of ruim oude apparaten op.', 'Les nouveaux appareils n\'obtiendront bientôt plus d\'adresse. Agrandissez la plage ou nettoyez les anciens appareils.', 'Presto i nuovi dispositivi non riceveranno più un indirizzo. Amplia l\'intervallo o elimina i vecchi dispositivi.', 'Pronto los dispositivos nuevos no recibirán dirección. Amplía el rango o limpia los dispositivos antiguos.', 'Nowe urządzenia wkrótce nie dostaną adresu. Powiększ zakres lub usuń stare urządzenia.'],
    ['fest', 'static', 'vast', 'fixe', 'fisso', 'fija', 'stały'],
    ['Fest', 'Static', 'Vast', 'Fixes', 'Fissi', 'Fijas', 'Stałe'],
    ['Dynamisch', 'Dynamic', 'Dynamisch', 'Dynamiques', 'Dinamici', 'Dinámicas', 'Dynamiczne'],
    ['Keine Adresse passt zu dieser Auswahl.', 'No address matches this selection.', 'Geen adres past bij deze selectie.', 'Aucune adresse ne correspond à cette sélection.', 'Nessun indirizzo corrisponde a questa selezione.', 'Ninguna dirección coincide con esta selección.', 'Żaden adres nie pasuje do wyboru.'],
    ['<b>Feste IPs:</b> Adressen außerhalb des DHCP-Bereichs gelten automatisch als fest. Hast du einem Gerät in der FRITZ!Box dauerhaft eine Adresse innerhalb des Bereichs zugewiesen, markiere es mit der Nadel.<br><br><b>Frei</b> heißt: Home Assistant kennt kein Gerät mit dieser Adresse. Offline-Geräte liefert die FRITZ!Box teils ohne IP. War ein Gerät einmal online, merkt sich die Karte seine Adresse. Alle anderen trägst du selbst ein.', '<b>Static IPs:</b> Addresses outside the DHCP range count as static automatically. If you permanently assigned a device an address inside the range in the FRITZ!Box, mark it with the pin.<br><br><b>Free</b> means: Home Assistant knows no device with this address. The FRITZ!Box sometimes reports offline devices without an IP. Once a device has been online, the card remembers its address. You enter all others yourself.', '<b>Vaste IP\'s:</b> Adressen buiten het DHCP-bereik gelden automatisch als vast. Heb je een apparaat in de FRITZ!Box een vast adres binnen het bereik gegeven, markeer het dan met de punaise.<br><br><b>Vrij</b> betekent: Home Assistant kent geen apparaat met dit adres. Offline apparaten meldt de FRITZ!Box soms zonder IP. Is een apparaat eens online geweest, dan onthoudt de kaart het adres. De rest voer je zelf in.', '<b>IP fixes :</b> les adresses hors de la plage DHCP sont automatiquement considérées comme fixes. Si vous avez attribué en permanence à un appareil une adresse de la plage dans la FRITZ!Box, marquez-le avec l\'épingle.<br><br><b>Libre</b> signifie que Home Assistant ne connaît aucun appareil avec cette adresse. La FRITZ!Box signale parfois les appareils hors ligne sans IP. Dès qu\'un appareil a été en ligne, la carte retient son adresse. Saisissez vous-même les autres.', '<b>IP fissi:</b> gli indirizzi fuori dall\'intervallo DHCP valgono automaticamente come fissi. Se nel FRITZ!Box hai assegnato in modo permanente un indirizzo dell\'intervallo a un dispositivo, segnalo con la puntina.<br><br><b>Libero</b> significa che Home Assistant non conosce dispositivi con questo indirizzo. A volte il FRITZ!Box segnala i dispositivi offline senza IP. Se un dispositivo è stato online, la scheda ne ricorda l\'indirizzo. Gli altri li inserisci tu.', '<b>IP fijas:</b> las direcciones fuera del rango DHCP cuentan automáticamente como fijas. Si en la FRITZ!Box asignaste de forma permanente una dirección del rango a un dispositivo, márcalo con la chincheta.<br><br><b>Libre</b> significa que Home Assistant no conoce ningún dispositivo con esa dirección. La FRITZ!Box a veces comunica los dispositivos desconectados sin IP. Si un dispositivo estuvo conectado, la tarjeta recuerda su dirección. Las demás las introduces tú.', '<b>Stałe IP:</b> adresy poza zakresem DHCP są automatycznie uznawane za stałe. Jeśli w FRITZ!Box na stałe przydzielono urządzeniu adres z zakresu, oznacz je pinezką.<br><br><b>Wolny</b> oznacza, że Home Assistant nie zna urządzenia z tym adresem. Urządzenia offline FRITZ!Box podaje czasem bez IP. Jeśli urządzenie było choć raz online, karta pamięta jego adres. Pozostałe wpisujesz samodzielnie.'],
    ['<b>DHCP-Bereich prüfen:</b> Home Assistant bekommt ihn von der FRITZ!Box nicht mitgeteilt. Angenommen ist die Werkseinstellung. Mit „DHCP-Bereich ändern“ trägst du deinen ein.<br><br>', '<b>Check the DHCP range:</b> The FRITZ!Box does not tell Home Assistant about it. The factory setting is assumed. Use “Change DHCP range” to enter yours.<br><br>', '<b>DHCP-bereik controleren:</b> De FRITZ!Box geeft het niet door aan Home Assistant. De fabrieksinstelling is aangenomen. Met "DHCP-bereik wijzigen" voer je het jouwe in.<br><br>', '<b>Vérifiez la plage DHCP :</b> la FRITZ!Box ne la communique pas à Home Assistant. Le réglage d\'usine est supposé. Saisissez la vôtre avec « Modifier la plage DHCP ».<br><br>', '<b>Controlla l\'intervallo DHCP:</b> il FRITZ!Box non lo comunica a Home Assistant. Si presume l\'impostazione di fabbrica. Inserisci il tuo con "Modifica intervallo DHCP".<br><br>', '<b>Revisa el rango DHCP:</b> la FRITZ!Box no se lo comunica a Home Assistant. Se supone el ajuste de fábrica. Introduce el tuyo con «Cambiar rango DHCP».<br><br>', '<b>Sprawdź zakres DHCP:</b> FRITZ!Box nie przekazuje go do Home Assistant. Przyjęto ustawienie fabryczne. Swój zakres wpiszesz przez „Zmień zakres DHCP”.<br><br>'],
    ['Bitte zwei Zahlen von 1 bis 254 eingeben, die erste kleiner als die zweite.', 'Please enter two numbers from 1 to 254, the first smaller than the second.', 'Voer twee getallen van 1 tot 254 in, het eerste kleiner dan het tweede.', 'Saisissez deux nombres de 1 à 254, le premier inférieur au second.', 'Inserisci due numeri da 1 a 254, il primo minore del secondo.', 'Introduce dos números del 1 al 254, el primero menor que el segundo.', 'Wpisz dwie liczby od 1 do 254, pierwszą mniejszą od drugiej.'],
    ['Keine IP-Adresse gefunden.', 'No IP address found.', 'Geen IP-adres gevonden.', 'Aucune adresse IP trouvée.', 'Nessun indirizzo IP trovato.', 'No se ha encontrado ninguna dirección IP.', 'Nie znaleziono adresu IP.'],
    ['FB Überblick', 'FB Overview', 'FB Overzicht', 'FB Vue d\'ensemble', 'FB Panoramica', 'FB Resumen', 'FB Przegląd'],
    ['Zustand des ganzen Netzes auf einen Blick', 'State of the whole network at a glance', 'De toestand van het hele netwerk in één oogopslag', 'L\'état de tout le réseau en un coup d\'œil', 'Lo stato di tutta la rete a colpo d\'occhio', 'El estado de toda la red de un vistazo', 'Stan całej sieci na pierwszy rzut oka'],
    ['FB Internet', 'FB Internet', 'FB Internet', 'FB Internet', 'FB Internet', 'FB Internet', 'FB Internet'],
    ['Status, Durchsatz, IP-Adressen und Neuverbindung', 'Status, throughput, IP addresses and reconnect', 'Status, doorvoer, IP-adressen en opnieuw verbinden', 'État, débit, adresses IP et reconnexion', 'Stato, traffico, indirizzi IP e riconnessione', 'Estado, tráfico, direcciones IP y reconexión', 'Stan, przepustowość, adresy IP i ponowne łączenie'],
    ['FB Datenverkehr', 'FB Traffic', 'FB Dataverkeer', 'FB Trafic', 'FB Traffico', 'FB Tráfico', 'FB Ruch danych'],
    ['Verlauf, Tagesvolumen und Hochrechnung', 'History, daily volume and projection', 'Verloop, dagvolume en prognose', 'Historique, volume quotidien et projection', 'Andamento, volume giornaliero e previsione', 'Historial, volumen diario y previsión', 'Przebieg, dzienna ilość danych i prognoza'],
    ['FB Leitung', 'FB Line', 'FB Lijn', 'FB Ligne', 'FB Linea', 'FB Línea', 'FB Linia'],
    ['Tarifabgleich, Leitungsqualität und Neuverbindungen', 'Plan comparison, line quality and reconnects', 'Abonnementsvergelijking, lijnkwaliteit en herverbindingen', 'Comparaison au forfait, qualité de ligne et reconnexions', 'Confronto con il contratto, qualità della linea e riconnessioni', 'Comparación con la tarifa, calidad de línea y reconexiones', 'Porównanie z umową, jakość linii i ponowne połączenia'],
    ['FB Verbindungen', 'FB Connections', 'FB Verbindingen', 'FB Connexions', 'FB Connessioni', 'FB Conexiones', 'FB Połączenia'],
    ['Verbindungsbaum nach Zugangspunkt oder Netzwerk', 'Connection tree by access point or network', 'Verbindingsboom per toegangspunt of netwerk', 'Arborescence par point d\'accès ou réseau', 'Albero delle connessioni per punto di accesso o rete', 'Árbol de conexiones por punto de acceso o red', 'Drzewo połączeń według punktu dostępowego lub sieci'],
    ['FB Analyse', 'FB Analysis', 'FB Analyse', 'FB Analyse', 'FB Analisi', 'FB Análisis', 'FB Analiza'],
    ['Findet schlechte Verbindungen und nennt Ursachen', 'Finds poor connections and names the causes', 'Vindt slechte verbindingen en noemt oorzaken', 'Trouve les mauvaises connexions et leurs causes', 'Trova le connessioni scarse e ne indica le cause', 'Encuentra malas conexiones y sus causas', 'Znajduje słabe połączenia i podaje przyczyny'],
    ['FB Aktivität', 'FB Activity', 'FB Activiteit', 'FB Activité', 'FB Attività', 'FB Actividad', 'FB Aktywność'],
    ['Online-Verlauf, neue Geräte und Ereignisse', 'Online history, new devices and events', 'Online-verloop, nieuwe apparaten en gebeurtenissen', 'Historique en ligne, nouveaux appareils et événements', 'Cronologia online, nuovi dispositivi ed eventi', 'Historial de conexión, dispositivos nuevos y eventos', 'Historia online, nowe urządzenia i zdarzenia'],
    ['FB Geräteverwaltung', 'FB Device management', 'FB Apparaatbeheer', 'FB Gestion des appareils', 'FB Gestione dispositivi', 'FB Gestión de dispositivos', 'FB Zarządzanie urządzeniami'],
    ['Hersteller, unbekannte Geräte und Aufräumen', 'Manufacturers, unknown devices and clean-up', 'Fabrikanten, onbekende apparaten en opruimen', 'Fabricants, appareils inconnus et nettoyage', 'Produttori, dispositivi sconosciuti e pulizia', 'Fabricantes, dispositivos desconocidos y limpieza', 'Producenci, nieznane urządzenia i porządki'],
    ['Feste und freie Adressen, DHCP-Bereich', 'Static and free addresses, DHCP range', 'Vaste en vrije adressen, DHCP-bereik', 'Adresses fixes et libres, plage DHCP', 'Indirizzi fissi e liberi, intervallo DHCP', 'Direcciones fijas y libres, rango DHCP', 'Stałe i wolne adresy, zakres DHCP'],
    ['FB Steuerung', 'FB Controls', 'FB Bediening', 'FB Commandes', 'FB Controlli', 'FB Controles', 'FB Sterowanie'],
    ['WLAN, Internetzugang, Portfreigaben, Rufumleitungen', 'Wi-Fi, internet access, port forwarding, call diversions', 'Wifi, internettoegang, poortvrijgaven, oproepomleidingen', 'Wi-Fi, accès à Internet, partages de ports, renvois d\'appel', 'Wi-Fi, accesso a Internet, porte aperte, deviazioni di chiamata', 'Wifi, acceso a Internet, puertos abiertos, desvíos de llamada', 'Wi-Fi, dostęp do internetu, porty, przekierowania połączeń'],
    ['FB Box und Repeater', 'FB Box and repeaters', 'FB Box en repeaters', 'FB Box et répéteurs', 'FB Box e ripetitori', 'FB Box y repetidores', 'FB Box i repeatery'],
    ['Firmware, Temperatur und Neustart', 'Firmware, temperature and restart', 'Firmware, temperatuur en herstarten', 'Micrologiciel, température et redémarrage', 'Firmware, temperatura e riavvio', 'Firmware, temperatura y reinicio', 'Oprogramowanie, temperatura i ponowne uruchamianie'],
    ['WLAN', 'Wi-Fi', 'Wifi', 'Wi-Fi', 'Wi-Fi', 'Wifi', 'Wi-Fi'],
    ['{0} WLAN', '{0} Wi-Fi', '{0} wifi', '{0} Wi-Fi', '{0} Wi-Fi', '{0} wifi', '{0} Wi-Fi'],
    ['3D-Drucker', '3D printer', '3D-printer', 'imprimante 3D', 'stampante 3D', 'impresora 3D', 'drukarka 3D'],
    ['FRITZ!Box (leer = automatisch)', 'FRITZ!Box (empty = automatic)', 'FRITZ!Box (leeg = automatisch)', 'FRITZ!Box (vide = automatique)', 'FRITZ!Box (vuoto = automatico)', 'FRITZ!Box (vacío = automático)', 'FRITZ!Box (puste = automatycznie)'],
    ['LAN-Anschluss', 'LAN port', 'LAN-poort', 'Port LAN', 'Porta LAN', 'Puerto LAN', 'Port LAN'],
    ['IP-Adresse', 'IP address', 'IP-adres', 'Adresse IP', 'Indirizzo IP', 'Dirección IP', 'Adres IP'],
    ['WLAN-Name', 'Wi-Fi name', 'Wifi-naam', 'Nom du Wi-Fi', 'Nome Wi-Fi', 'Nombre del wifi', 'Nazwa Wi-Fi'],
    ['MAC-Adresse', 'MAC address', 'MAC-adres', 'Adresse MAC', 'Indirizzo MAC', 'Dirección MAC', 'Adres MAC'],
    ['WLAN-Signal', 'Wi-Fi signal', 'Wifi-signaal', 'Signal Wi-Fi', 'Segnale Wi-Fi', 'Señal wifi', 'Sygnał Wi-Fi'],
    ['WLAN gut', 'Wi-Fi good', 'Wifi goed', 'Wi-Fi bon', 'Wi-Fi buono', 'Wifi buena', 'Wi-Fi dobre'],
    ['Es klingelt …', 'Ringing …', 'Gaat over …', 'Ça sonne …', 'Sta squillando …', 'Sonando …', 'Dzwoni …'],
    ['WLAN-Details ausblenden', 'Hide Wi-Fi details', 'Wifi-details verbergen', 'Masquer les détails Wi-Fi', 'Nascondi dettagli Wi-Fi', 'Ocultar detalles del wifi', 'Ukryj szczegóły Wi-Fi'],
    ['WLAN-Details', 'Wi-Fi details', 'Wifi-details', 'Détails Wi-Fi', 'Dettagli Wi-Fi', 'Detalles del wifi', 'Szczegóły Wi-Fi'],
    ['QR-Code ausblenden', 'Hide QR code', 'QR-code verbergen', 'Masquer le QR code', 'Nascondi codice QR', 'Ocultar código QR', 'Ukryj kod QR'],
    ['FRITZ!Box (angenommen)', 'FRITZ!Box (assumed)', 'FRITZ!Box (aangenomen)', 'FRITZ!Box (supposée)', 'FRITZ!Box (presunto)', 'FRITZ!Box (supuesta)', 'FRITZ!Box (przyjęto)'],
    ['DHCP-Bereich', 'DHCP range', 'DHCP-bereik', 'Plage DHCP', 'Intervallo DHCP', 'Rango DHCP', 'Zakres DHCP'],
    ['frei, im DHCP-Bereich', 'free, in the DHCP range', 'vrij, in het DHCP-bereik', 'libre, dans la plage DHCP', 'libero, nell\'intervallo DHCP', 'libre, en el rango DHCP', 'wolny, w zakresie DHCP'],
    ['IP-Adressen', 'IP addresses', 'IP-adressen', 'Adresses IP', 'Indirizzi IP', 'Direcciones IP', 'Adresy IP'],
    ['FB IP-Adressen', 'FB IP addresses', 'FB IP-adressen', 'FB Adresses IP', 'FB Indirizzi IP', 'FB Direcciones IP', 'FB Adresy IP'],
    ['Zugangspunkt unbekannt', 'Unknown access point', 'Toegangspunt onbekend', 'Point d\'accès inconnu', 'Punto di accesso sconosciuto', 'Punto de acceso desconocido', 'Nieznany punkt dostępowy'],
    ['Feste IP', 'Static IP', 'Vast IP', 'IP fixe', 'IP fisso', 'IP fija', 'Stały IP'],
    ['Aussetzer#1', 'dropout', 'onderbreking', 'coupure', 'interruzione', 'corte', 'przerwa'],
    ['Aussetzer#T', 'Dropouts', 'Onderbrekingen', 'Coupures', 'Interruzioni', 'Cortes', 'Przerwy'],
    ['Geräte#T', 'Devices', 'Apparaten', 'Appareils', 'Dispositivi', 'Dispositivos', 'Urządzenia'],
    ['Verbindungen#T', 'Connections', 'Verbindingen', 'Connexions', 'Connessioni', 'Conexiones', 'Połączenia'],
    ['Für diesen Zeitraum sind keine Werte aufgezeichnet.', 'No values were recorded for this period.', 'Voor deze periode zijn geen waarden opgeslagen.', 'Aucune valeur n’a été enregistrée pour cette période.', 'Nessun valore registrato per questo periodo.', 'No hay valores registrados para este periodo.', 'Brak zapisanych wartości dla tego okresu.'],
    ['An', 'On', 'Aan', 'Activé', 'Attivato', 'Encendido', 'Włączone'],
  ];

  /* ───────────── 1 · Überblick ───────────── */
  class Overview extends Card {
    get vendors() { return true; }
    static get form() { return JUDGE(); }
    get lead() { return true; }
    async load() { const [D, line] = await Promise.all([this.insight(24), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const con = this.st('is_connected'), on = this.clients().filter((c) => c.online), d = this.data;
      const X = d ? judge(this.clients(), d.D, this.cfg) : [], F = d ? this.findings(d.D, d.line, X) : [], N = (k) => X.filter((x) => x.a.cls === k).length;
      const nm = [num(this.st('link_noise_margin_received')), num(this.st('link_noise_margin_sent'))].filter((v) => v != null), un = d ? d.line.ev.filter((e) => !e.auto).length : 0;
      const net = !con || bad(con.state) ? null : con.state !== 'on' ? 0 : Math.max(10, 100 - Math.min(45, un * 4) - (nm.length && Math.min(...nm) < 4 ? 25 : nm.length && Math.min(...nm) < 6 ? 8 : 0));
      const sg = on.filter((c) => c.signal != null).map((c) => [0, 15, 60, 100, 100][sigLevel(c.signal, this.cfg).n]), wifi = sg.length ? avg(sg) : null;
      const stab = X.length ? avg(X.map((x) => 100 - Math.min(100, Math.max(0, x.h.drops.length - 1) * 15))) : null;
      const R = [[tt('Internet'), net, 'k1', 84], [tt('WLAN-Signal'), wifi, 'k3', 66], [tt('Stabilität'), stab, 'k2', 48]];
      const title = con?.state === 'off' ? tt('Kein Internet') : !d ? tt('Dein Netz') : N('crit') ? `${tt('{0} Probleme', plural(N('crit'), tt('Gerät hat'), tt('Geräte haben')))}` : F.length || N('warn') ? tt('Läuft, mit kleinen Schwächen') : tt('Dein Netz läuft rund');
      const up = this.st('connection_uptime'), nw = newDevices(this.hass, this.m, this.box, this.clients());
      const worst = X.filter((x) => x.a.cls === 'crit' || x.a.cls === 'warn');
      const cap = tt('{0} · {1} online', esc(this.box.name), plural(on.length, tt('Gerät'), tt('Geräte')));
      if (this.shut) return this.head(title, '', cap);
      return `<div class="hero"><svg viewBox="0 0 200 200" role="img" aria-label="${R.map(([l, v]) => `${l} ${v == null ? tt('nicht gemessen') : nf(v) + tt(' Prozent')}`).join(', ')}">${R.map(([, v, k, r]) => { const c = 2 * Math.PI * r; return `<circle class="ring bg" cx="100" cy="100" r="${r}"/>${v == null ? '' : `<circle class="ring fg ${k}" cx="100" cy="100" r="${r}" transform="rotate(-90 100 100)" stroke-dasharray="${(c * Math.max(1, v) / 100).toFixed(1)} ${c.toFixed(1)}"/>`}`; }).join('')}</svg>
      <div><h2>${foldBtn('#', esc(this.cfg.title || title), false)}</h2><div class="cap">${cap}</div><div class="legend">${R.map(([l, v, k]) => `<div class="${k}"><i></i><span><b>${v == null ? '–' : `${nf(v)} %`}</b><span class="cap">${l}</span></span></div>`).join('')}</div></div></div>
      <div class="sec tiles">${tile(tt('Download'), fRate(mbit(this.st('kb_s_received'))))}${tile(tt('Upload'), fRate(mbit(this.st('kb_s_sent'))))}${up && !bad(up.state) ? tile(tt('Verbunden seit'), fDur(since(up.state))) : ''}${nw.length ? tile(tt('Neu im Netz'), plural(nw.length, tt('Gerät'), tt('Geräte')), esc(this.who(nw[0].c).maker || nw[0].c.name)) : d?.line.avail != null ? tile(tt('Verfügbarkeit'), `${nf(d.line.avail, d.line.avail > 99.99 ? 0 : 2)} %`, tt('letzte 7 Tage')) : ''}</div>
      ${!d ? this.wait(tt('Verlauf wird ausgewertet …')) : `${F.length ? sec(tk('Das fällt auf'), this.fd(F.slice(0, 2)), F.length > 2 ? `${tt('und {0} weitere in der Analyse', F.length - 2)}` : '', F.length) : ''}
      ${worst.length ? sec(tk('Geräte im Blick'), `<div class="devs">${worst.slice(0, 4).map((x) => this.dev(x.c, x.a.why.join(' · '), '', `<span class="score c-${x.a.cls}"><span>${x.a.score}</span></span>`)).join('')}</div>`, worst.length > 4 ? `${tt('{0} insgesamt', worst.length)}` : '', worst.length) : ''}`}`;
    }
  }

  /* ───────────── 2 · Internet ───────────── */
  class Internet extends Card {
    static get form() { return [{ name: 'hide_ip', selector: { boolean: {} } }]; }
    every() { return 2 * MIN; }
    async load() {
      const t1 = Date.now(), t0 = t1 - HOUR, d = this.box.r.kb_s_received, u = this.box.r.kb_s_sent, S = this.hass.states;
      if (!d && !u) return {};
      const h = await history(this.hass, [d, u], t0, t1);
      return { d: buckets(h[d], t0, t1, 60, rateFactor(S[d])), u: buckets(h[u], t0, t1, 60, rateFactor(S[u])) };
    }
    flow(k, ic, label, role, maxRole, pts) {
      const v = mbit(this.st(role)), max = mbit(this.st(maxRole)), [n, u] = rateParts(v), pct = v != null && max ? Math.min(100, v / max * 100) : null;
      return `<div class="flow ${k}"><div class="lb">${icon(ic)}<span class="t">${label}</span></div><div class="big" style="color:var(--tx)">${n}<small>${u}</small></div>${pts ? spark(pts, k, 200, 58) : `<div class="spark"></div>`}
        ${pct != null ? `<div class="meter"><i style="width:${pct.toFixed(1)}%"></i></div><div class="cap">${tt('{0} % von {1}', nf(pct), fRate(max))}</div>` : ''}</div>`;
    }
    ip(l, st) {
      if (!st || bad(st.state)) return '';
      return this.cfg.hide_ip && !this.ui.ip ? `<button class="tile" data-act="flip" data-v="ip"><span class="cap">${l}</span>${tt('<b>Anzeigen</b>')}</button>` : tile(l, esc(st.state), '', 'sm');
    }
    html() {
      const c = this.st('is_connected'), l = this.st('is_linked'), up = this.st('connection_uptime'), type = this.st('connection_type');
      const p = !c || bad(c.state) ? pill('', tt('Status unbekannt')) : c.state === 'on' ? pill('good', tt('Verbunden')) : pill('crit', l?.state === 'on' ? tt('Leitung da, kein Internet') : tt('Getrennt'));
      const has = this.box.r.kb_s_received || this.box.r.kb_s_sent;
      return `${this.head(tt('Internet'), p, type && !bad(type.state) ? `${tt('über {0}', esc(type.state))}` : '')}
      ${has ? `<div class="flows">${this.flow('k1', 'down', tt('Download'), 'kb_s_received', 'max_kb_s_received', this.data?.d)}${this.flow('k2', 'up', tt('Upload'), 'kb_s_sent', 'max_kb_s_sent', this.data?.u)}</div>` : this.note(tt('Diese FRITZ!Box liefert keine Durchsatzwerte. Aktiviere dort „Statusinformationen über UPnP übertragen“.'))}
      <div class="sec tiles">${up && !bad(up.state) ? tile(tt('Verbunden seit'), fDur(since(up.state)), fDate(up.state)) : ''}${this.ip('IPv4', this.st('external_ip'))}${this.ip('IPv6', this.st('external_ipv6'))}</div>
      <div class="btns">${this.armBtn(this.box.r.reconnect, 'refresh', tt('Neu verbinden'), tt('Internet kurz trennen?'))}</div>${this.failNote()}`;
    }
  }

  /* ───────────── 3 · Datenverkehr ───────────── */
  class Traffic extends Card {
    static get form() { return [{ name: 'hours', selector: opts({ 1: tt('1 Stunde'), 6: tt('6 Stunden'), 24: tt('24 Stunden'), 168: tt('7 Tage') }) }]; }
    init() { this.ui.range = Number(this.cfg.hours) || 6; }
    every() { return this.ui.range <= 6 ? MIN : 10 * MIN; }
    async load() {
      const S = this.hass.states, r = this.box.r, t1 = Date.now(), t0 = t1 - this.ui.range * HOUR, d = r.kb_s_received, u = r.kb_s_sent;
      let D, U;
      if (this.ui.range <= 24) {
        const h = await history(this.hass, [d, u], t0, t1), n = 120;
        D = buckets(h[d], t0, t1, n, rateFactor(S[d])); U = buckets(h[u], t0, t1, n, rateFactor(S[u]));
      } else {
        const s = await statistics(this.hass, [d, u], t0, 'hour', ['mean']);
        const f = (id) => (s[id] || []).map((x) => [ms(x.start) + HOUR / 2, x.mean == null ? null : x.mean * rateFactor(S[id])]);
        D = f(d); U = f(u); if (!D.length && !U.length) throw new Error(tt('Noch keine Langzeitstatistik vorhanden'));
        if (D.length !== U.length && D.length) { const m = new Map(U); U = D.map(([t]) => [t, m.get(t) ?? null]); }
      }
      const vol = await shared(this.hass, `vol:${this.box.id}`, 9 * MIN, async () => {
        const mid = new Date(); mid.setHours(0, 0, 0, 0); const m1 = new Date(mid.getFullYear(), mid.getMonth(), 1).getTime(), w = new Date(mid).setDate(mid.getDate() - 6);
        const s = await statistics(this.hass, [r.gb_received, r.gb_sent], Math.min(m1, w), 'day', ['change']);
        const map = (id) => new Map((s[id] || []).map((x) => [new Date(ms(x.start)).toDateString(), (x.change || 0) * sizeFactor(S[id])])), a = map(r.gb_received), b = map(r.gb_sent);
        const day = (t) => { const k = new Date(t).toDateString(); return { t, d: a.get(k) ?? null, u: b.get(k) ?? null }; };
        const week = [6, 5, 4, 3, 2, 1, 0].map((i) => day(new Date(mid).setDate(mid.getDate() - i))), month = [];
        for (let t = new Date(m1); t <= mid; t.setDate(t.getDate() + 1)) month.push(day(t.getTime()));
        const have = month.filter((x) => x.d != null || x.u != null), sum = have.reduce((q, x) => q + (x.d || 0) + (x.u || 0), 0), days = have.length - 1 + (Date.now() - mid) / DAY, len = new Date(mid.getFullYear(), mid.getMonth() + 1, 0).getDate();
        return { week, sum, partial: have.length < month.length, avg: days > 1 ? sum / days : null, proj: days > 3 && have.length === month.length ? sum / days * len : null };
      }).catch(() => null);
      return { t0, t1, D, U, vol };
    }
    html() {
      const d = this.data, rg = this.seg('range', this.ui.range, { 1: tt('1 Std.'), 6: tt('6 Std.'), 24: tt('24 Std.'), 168: tt('7 Tage') });
      if (!this.box.r.kb_s_received && !this.box.r.kb_s_sent) return this.head(tt('Datenverkehr')) + `<div class="empty">${tt('Keine Durchsatz-Sensoren vorhanden.')}</div>`;
      const vals = (p) => (p || []).map((q) => q[1]).filter((v) => v != null), mx = (p) => vals(p).length ? Math.max(...vals(p)) : null, V = d?.vol, wk = V?.week.some((x) => x.d != null) ? V.week : null;
      const top = wk && Math.max(...wk.map((x) => (x.d || 0) + (x.u || 0)), 0.1), pk = this.ui.range > 24 ? tt('Höchstes Stundenmittel') : tt('Spitze'), some = !!d && vals(d.D).length + vals(d.U).length > 0;
      return `${this.head(tt('Datenverkehr'), rg)}
      ${d && !some ? '' : `<div class="lg"><span><span class="key k1"></span>${tt('Download')}</span><span><span class="key k2"></span>${tt('Upload')}</span><span class="sp"></span><span>Mbit/s</span></div>`}
      <div class="plot"${d && !some ? ' style="min-height:0"' : ''}>${d && !some ? `<div class="empty">${tt('Für diesen Zeitraum sind keine Werte aufgezeichnet.')}</div>` : d ? chart({ w: this.pw(), h: 230, t0: d.t0, t1: d.t1, long: this.ui.range > 24, series: [{ name: tt('Download'), c: 'k1', pts: d.D }, { name: tt('Upload'), c: 'k2', pts: d.U }] }) : this.wait()}<div class="tip" data-k="tip" data-static></div></div>
      ${some ? `<div class="cap" style="margin-top:14px">${pk}: ↓ ${fRate(mx(d.D))}, ↑ ${fRate(mx(d.U))}</div>` : ''}
      ${wk ? sec(tk('Datenvolumen pro Tag'), `<div class="cols">${wk.map((x) => { const s = (x.d || 0) + (x.u || 0); return `<div class="col" title="↓ ${fSize(x.d)}, ↑ ${fSize(x.u)}"><b>${x.d == null && x.u == null ? '–' : nf(s, s < 10 ? 1 : 0)}</b><div class="st">${s ? `<i class="k2" style="height:${((x.u || 0) / top * 100).toFixed(1)}%"></i><i class="k1" style="height:${((x.d || 0) / top * 100).toFixed(1)}%"></i>` : ''}</div>${new Date(x.t).toLocaleDateString(LOC, { weekday: 'short' })}</div>`; }).join('')}</div>`, 'GB') : ''}
      ${V?.sum ? `<div class="sec tiles">${tile(V.partial ? tt('Diesen Monat erfasst') : tt('Dieser Monat'), fSize(V.sum))}${V.avg != null ? tile(tt('Pro Tag im Schnitt'), fSize(V.avg)) : ''}${V.proj != null ? tile(tt('Hochrechnung Monatsende'), fSize(V.proj)) : ''}</div>` : ''}`;
    }
    pw() { return Math.max(220, this.w || 400); }
    after() {
      const p = this.shadowRoot.querySelector('.plot'); if (!p || p._on) return; p._on = true;
      const tip = p.querySelector('.tip'), hide = () => { tip.innerHTML = ''; };
      p.addEventListener('pointermove', (e) => {
        const d = this.data; if (!d?.D.length || !p.querySelector('svg')) { hide(); return; }
        const w = this.pw(), x = e.clientX - p.getBoundingClientRect().left, t = d.t0 + (x - 40) / (w - 46) * (d.t1 - d.t0);
        let i = 0; d.D.forEach((q, j) => { if (Math.abs(q[0] - t) < Math.abs(d.D[i][0] - t)) i = j; });
        const px = 40 + (d.D[i][0] - d.t0) / (d.t1 - d.t0) * (w - 46);
        tip.innerHTML = `<i style="left:${px}px"></i><div style="${px > w / 2 ? `right:${w - px + 12}px` : `left:${px + 12}px`}"><b>${this.ui.range > 24 ? fDate(d.D[i][0]) : fTime(d.D[i][0])}</b><br><span class="key k1"></span>${fRate(d.D[i][1])}<br><span class="key k2"></span>${fRate(d.U[i]?.[1])}</div>`;
      });
      p.addEventListener('pointerleave', hide); p.addEventListener('pointercancel', hide);
    }
  }

  /* ───────────── 4 · Leitung ───────────── */
  class Line extends Card {
    static get form() { return [{ name: 'tariff_down', selector: num_(1, 10000, 'Mbit/s') }, { name: 'tariff_up', selector: num_(1, 10000, 'Mbit/s') }]; }
    load() { return lineWeek(this.hass, this.box); }
    scale(l, v, f, stops, max) {
      if (v == null) return ''; const [c, t] = f(v), pos = Math.min(98, Math.max(2, v / max * 100));
      return `<div class="tile scale"><span class="cap">${l}</span><b>${nf(v, 1)} dB</b><div class="tr">${stops.map(([k, w]) => `<i class="b-${k}" style="flex:${w}"></i>`).join('')}<i class="p" style="left:${pos}%"></i></div><small class="c-${c}" style="font-weight:600">${t}</small></div>`;
    }
    rate(k, l, link, max, tariff) {
      const v = mbit(this.st(link)) ?? mbit(this.st(max)), m = mbit(this.st(max)), [n, u] = rateParts(v), use = m ?? v, pct = tariff && use != null ? use / tariff * 100 : null;
      return `<div class="flow ${k}"><div class="lb">${icon(k === 'k1' ? 'down' : 'up')}<span class="t">${l}</span></div><div class="big" style="color:var(--tx)">${n}<small>${u}</small></div>${pct != null ? `<div class="meter" style="margin-top:14px"><i style="width:${Math.min(100, pct)}%"></i></div><div class="cap">${tt('{0} % vom Tarif ({1})', nf(pct), fRate(tariff))}</div>` : m != null ? `<div class="cap" style="margin-top:6px">${tt('davon nutzbar {0}', fRate(m))}</div>` : ''}</div>`;
    }
    html() {
      const v = (r) => num(this.st(r)), type = this.st('connection_type')?.state, con = this.st('is_connected'), d = this.data, ev = d?.ev, un = ev?.filter((e) => !e.auto) || [], auto = (ev?.length || 0) - un.length;
      const nd = v('link_noise_margin_received'), nu = v('link_noise_margin_sent'), ad = v('link_attenuation_received'), au = v('link_attenuation_sent'), dsl = [nd, nu, ad, au].some((x) => x != null);
      const worst = [nd, nu].filter((x) => x != null).map((x) => rateNoise(x)[0]), d1 = un.filter((e) => e.t > Date.now() - DAY).length;
      const state = !con || bad(con.state) ? ['', tt('Status unbekannt')] : con.state === 'off' ? ['crit', tt('Getrennt')] : worst.includes('crit') || d1 >= 3 ? ['crit', tt('Instabil')] : worst.includes('warn') || un.length >= 4 ? ['warn', tt('Beobachten')] : ev ? ['good', tt('Stabil')] : ['', tt('Wird geprüft')];
      const NZ = [['crit', 4], ['warn', 2], ['good', 9]], AZ = [['good', 25], ['warn', 15], ['crit', 20]], day = (i) => { const t = new Date(); t.setHours(0, 0, 0, 0); return t.setDate(t.getDate() - i); };
      const wk = ev && [6, 5, 4, 3, 2, 1, 0].map((i) => { const a = day(i), b = day(i - 1); return { a, e: ev.filter((x) => x.t >= a && x.t < b) }; });
      return `${this.head(tt('Leitung'), pill(...state), type && !bad(type) ? `${tt('Anschluss über {0}', esc(type))}` : '')}
      <div class="flows">${this.rate('k1', tt('Download'), 'link_kb_s_received', 'max_kb_s_received', this.cfg.tariff_down)}${this.rate('k2', tt('Upload'), 'link_kb_s_sent', 'max_kb_s_sent', this.cfg.tariff_up)}</div>
      ${dsl ? sec(tk('Leitungsqualität'), `<div class="tiles">${this.scale(tt('Störabstand ↓'), nd, rateNoise, NZ, 15)}${this.scale(tt('Störabstand ↑'), nu, rateNoise, NZ, 15)}${this.scale(tt('Dämpfung ↓'), ad, rateAtt, AZ, 60)}${this.scale(tt('Dämpfung ↑'), au, rateAtt, AZ, 60)}</div>`) : /dsl/i.test(type || '') ? this.note(tt('Störabstand und Dämpfung sind ab Werk deaktiviert. Aktiviere die vier Entitäten beim Gerät deiner FRITZ!Box, dann erscheinen sie hier.')) : ''}
      ${!ev ? this.wait() : sec(tk('Neuverbindungen'), `<div class="week">${wk.map(({ a, e }) => { const n = e.filter((x) => !x.auto).length; return `<div><i class="${n > 2 ? 'c' : n ? 'w' : ''}">${e.length}</i>${new Date(a).toLocaleDateString(LOC, { weekday: 'short' })}</div>`; }).join('')}</div>
        ${un.length ? `<div class="feed" style="margin-top:18px">${un.slice(0, 4).map((e) => `<div class="ev warn"><span>${fDate(e.t)}</span><span class="cap">${e.open ? tt('dauert an') : e.dur == null ? tt('kurz') : fDur(e.dur)}</span></div>`).join('')}</div>` : ''}
        ${auto ? this.note(`${tt('<b>{0} immer etwa zur gleichen Zeit</b> (gegen {1} Uhr). Das ist vermutlich die automatische Trennung und zählt nicht als Störung.', plural(auto, tt('Trennung'), tt('Trennungen')), fTime(ev.find((e) => e.auto).t))}`) : ''}`, d.avail != null ? `${tt('{0} % verfügbar', nf(d.avail, d.avail > 99.99 ? 0 : 2))}` : '')}`;
    }
  }

  /* ───────────── 5 · Verbindungen ───────────── */
  class Connections extends Card {
    get vendors() { return true; }
    static get form() { return [{ name: 'group_by', selector: opts({ ap: tt('Zugangspunkt'), net: tt('Netzwerk') }) }, ...THRESH]; }
    init() { this.ui.group = this.cfg.group_by === 'net' ? 'net' : 'ap'; this.ui.show ??= 'online'; this.ui.pick = ''; }
    getCardSize() { return 14; }
    // Verbindungsbaum: links und rechts vom Zugangspunkt, auf schmalen Karten darunter
    tree(groups, sub, full) {
      const w = Math.max(260, this.w || 400), wide = w >= 740, H = 62, max = full ? 1e9 : wide ? 12 : 6; let y = 0, gap_ = 0, lines = '', html = '';
      const rank = (c) => (c.online ? 0 : 1000) + (c.kind === 'lan' ? 0 : c.signal == null ? 500 : -c.signal);
      const style = (c) => { const l = c.online && c.kind !== 'lan' ? sigLevel(c.signal, this.cfg) : null; return !c.online ? ['c-none', 'weak'] : c.kind === 'lan' ? ['k3', ''] : !l ? ['c-none', ''] : l.n >= 3 ? ['c-good', ''] : l.n === 2 ? ['c-warn', 'mid'] : ['c-crit', 'weak']; };
      const pill = (c, x, yy, ww) => { const [k] = style(c); return `<button class="nd ${c.online ? '' : 'off'}" data-k="n-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}" title="${esc(c.name)}" style="left:${x}px;top:${yy}px;width:${ww}px"><span class="g ${k}">${icon(glyph(c, c.ident))}</span><span class="m"><b>${esc(c.name)}</b><span class="cap">${esc(sub(c, wide))}</span></span>${c.online && c.kind !== 'lan' ? bars(c.signal, this.cfg) : ''}</button>`; };
      for (const [g, all] of groups) {
        const L = [...all].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, LOC)), shut = !full && isShut(`${this.ui.group}|${g}`), cut = shut ? [] : L.length > max ? L.slice(0, max - 1) : L, rest = shut ? 0 : L.length - cut.length, n = cut.length + (rest ? 1 : 0);
        const wl = all.filter((c) => c.kind === 'wlan').length, la = all.filter((c) => c.kind === 'lan').length, info = [wl && `${tt('{0} WLAN', wl)}`, la && `${la} LAN`].filter(Boolean).join(' · ') || plural(all.length, tt('Gerät'), tt('Geräte'));
        const U = this.ui.group === 'ap' ? mesh.v?.up[g] : null, upl = U ? `${tt('über {0}', U.to)}${U.lan ? ', LAN' : U.band ? `, ${U.band}` : ''}` : '', HH = upl ? (wide ? (shut ? 78 : 112) : 92) : 56;
        const hub = (x, yy, ww) => `<${full ? 'div' : 'button'} class="hub" data-k="h-${esc(g)}" ${full ? '' : `data-act="fold" data-v="${esc(`${this.ui.group}|${g}`)}" aria-expanded="${!shut}"`} style="left:${x}px;top:${yy}px;height:${HH}px;${ww ? `width:${ww}px` : ''}">${icon(this.ui.group === 'net' ? (g === 'LAN' ? 'lan' : 'wifi') : 'box')}<span style="min-width:0"><b>${esc(g)}</b><span class="cap">${info}${upl ? `<br>${esc(upl)}` : ''}</span></span>${full ? '' : icon('chev')}</${full ? 'div' : 'button'}>`;
        const more = (x, yy, ww) => `<button class="nd more" data-k="m-${esc(g)}" data-act="pick" data-v="${esc(g)}" style="left:${x}px;top:${yy}px;width:${ww}px">${tt('{0} weitere anzeigen', rest)}</button>`;
        if (wide) {
          const half = Math.ceil(n / 2), hw = Math.min(250, w * .25), gap = Math.min(110, w * .085), pw = (w - hw - 2 * gap) / 2, bh = Math.max(HH, Math.max(1, half) * H - 8), cy = y + bh / 2;
          for (let i = 0; i < n; i++) {
            const left = i < half, cnt = left ? half : n - half, k = left ? i : i - half, yy = y + (bh - (cnt * H - 8)) / 2 + k * H, my = yy + 27, x = left ? 0 : w - pw, a = left ? pw : w - pw, b = left ? pw + gap : w - pw - gap, sy = cy + (cnt > 1 ? (k / (cnt - 1) - .5) * 28 : 0), [col, ls] = i < cut.length ? style(cut[i]) : ['c-none', 'weak'];
            lines += `<path class="${col} ${ls}" d="M${b} ${sy.toFixed(1)}C${(a + b) / 2} ${sy.toFixed(1)} ${(a + b) / 2} ${my} ${a} ${my}"/>`;
            html += i < cut.length ? pill(cut[i], x, yy, pw) : more(x, yy, pw);
          }
          html += (shut ? hub((w - Math.min(460, w * .6)) / 2, y, Math.min(460, w * .6)) : hub(pw + gap, cy - HH / 2, hw)); gap_ = shut ? 14 : 34; y += bh + gap_;
        } else {
          html += hub(0, y, 0); const y0 = y + HH; y = y0 + 10;
          if (shut) { gap_ = 12; y = y0 + gap_; continue; }
          lines += `<path class="trunk" d="M20 ${y0}V${y + (n - 1) * H + 14}"/>`;
          for (let i = 0; i < n; i++) { const my = y + 27, [col, ls] = i < cut.length ? style(cut[i]) : ['c-none', 'weak']; lines += `<path class="${col} ${ls}" d="M20 ${my - 13}Q20 ${my} 33 ${my}H44"/>`; html += i < cut.length ? pill(cut[i], 44, y, w - 44) : more(44, y, w - 44); y += H; }
          y += 20; gap_ = 28;
        }
      }
      return `<div class="tree" style="height:${Math.max(0, y - gap_)}px"><svg width="${w}" height="${y}" aria-hidden="true">${lines}</svg>${html}</div>`;
    }
    html() {
      const all = clientList(this.hass, this.m).map((c) => ({ ...c, ident: this.who(c) })), on = all.filter((c) => c.online), u = this.ui, weak = (c) => c.online && sigLevel(c.signal, this.cfg)?.n === 1;
      if (!all.length) return this.head(tt('Verbindungen#T')) + `<div class="empty">${tt('Keine Geräte gefunden. Schalte in den Optionen der Integration die Netzwerkgeräte-Verfolgung ein.')}</div>`;
      const noMesh = on.length > 0 && on.every((c) => c.ap === UNKNOWN_AP), gk = (c) => u.group === 'ap' ? c.ap : c.kind === 'lan' ? 'LAN' : c.ssid || tt('Netzwerk unbekannt');
      const groups = [...on.reduce((m, c) => m.set(gk(c), (m.get(gk(c)) || 0) + 1), new Map())].sort((a, b) => (a[0] === UNKNOWN_AP) - (b[0] === UNKNOWN_AP) || (b[0] === this.box.name) - (a[0] === this.box.name) || b[1] - a[1]);
      if (u.pick && !groups.some(([g]) => g === u.pick)) u.pick = '';
      const q = (u.q || '').toLowerCase().trim(), F = { online: (c) => c.online, wlan: (c) => c.online && c.kind === 'wlan', lan: (c) => c.online && c.kind === 'lan', weak, offline: (c) => !c.online, ...Object.fromEntries(Object.values(BAND).map((b) => [b, (c) => c.online && c.band === b])) }, inG = (c) => !u.pick || gk(c) === u.pick, n = (k) => all.filter((c) => F[k](c) && inG(c)).length;
      const list = all.filter((c) => (q || (F[u.show] || F.online)(c)) && inG(c) && (!q || [c.name, c.ip, c.mac, c.host, c.ssid, c.ap, c.ident.maker, c.ident.hint].join(' ').toLowerCase().includes(q)));
      const lim = u.more || q ? 1e9 : 8;
      const sub = (c, wide) => !c.online ? (c.last ? `${tt('zuletzt vor {0}', fDur(since(c.last)))}` : tt('offline')) : [c.ident.generic && (c.ident.maker || c.ident.hint), c.kind === 'lan' && (c.port ? `LAN ${c.port}` : 'LAN'), c.band, c.guest && tt('Gast'), c.down != null ? fRate(c.down) : c.maxDown != null ? `${tt('bis {0}', fRate(c.maxDown))}` : '', (wide || noMesh) && c.ip].filter(Boolean).join(' · ') || c.ip || kindT(c);
      const T = [...list.reduce((m, c) => m.set(gk(c), [...(m.get(gk(c)) || []), c]), new Map())], ord = new Map(groups.map(([g], i) => [g, i])); T.sort((a, b) => (ord.get(a[0]) ?? 99) - (ord.get(b[0]) ?? 99));
      const lg = (k, l, d = '') => `<span><svg viewBox="0 0 28 6" class="${k}" aria-hidden="true"><path d="M2 3H26" ${d ? `stroke-dasharray="${d}"` : ''}/></svg>${l}</span>`;
      return `${this.head(tt('Verbindungen#T'), noMesh ? '' : this.seg('group', u.group, { ap: tt('Zugangspunkt'), net: tt('Netzwerk') }), `${tt('{0} von {1} Geräten online', nf(on.length), nf(all.length))}`)}
      ${noMesh ? this.note(tt('Die FRITZ!Box liefert keine Mesh-Informationen, deshalb fehlen Zugangspunkt und Verbindungsart. Ist in den Optionen der Integration die „alte Erkennungsmethode“ aktiv, schalte sie aus.')) : this.chips('pick', u.pick, [['', tt('Alle'), on.length], ...groups.map(([g, k]) => [g, g, k])])}
      <div style="margin-top:12px">${this.chips('show', u.show, [['online', tt('Online'), n('online')], ...(noMesh ? [] : [['wlan', tt('WLAN'), n('wlan')], ['lan', 'LAN', n('lan')], ...Object.values(BAND).filter((b) => on.some((c) => c.band === b)).map((b) => [b, b, n(b)])]), ...(all.some((c) => c.signal != null) ? [['weak', tt('Schwach'), n('weak')]] : []), ['offline', tt('Offline'), n('offline')]])}</div>
      <input type="search" placeholder="${tt('Name, Hersteller, IP oder WLAN')}" aria-label="${tt('Geräte suchen')}">
      ${!list.length ? `<div class="empty">${tt('Kein Gerät passt zu dieser Auswahl.')}</div>` : noMesh ? `<div class="devs" style="margin-top:18px">${list.slice(0, lim).map((c) => this.dev(c, sub(c), '')).join('')}</div>${!q && list.length > 8 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${u.more ? tt('Weniger anzeigen') : `${tt('Alle {0} anzeigen', list.length)}`}</button></div>` : ''}`
        : `${this.tree(T, sub, !!(u.pick || q))}${u.show === 'offline' ? '' : `<div class="lines">${lg('k3', 'LAN')}${lg('c-good', tt('WLAN gut'))}${lg('c-warn', tt('mittel'), '6 5')}${lg('c-crit', tt('schwach'), '1 6')}</div>`}`}`;
    }
  }

  /* ───────────── 6 · Analyse ───────────── */
  class Analysis extends Card {
    get vendors() { return true; }
    static get form() { return [{ name: 'hours', selector: opts({ 24: tt('24 Stunden'), 72: tt('3 Tage'), 168: tt('7 Tage') }) }, ...JUDGE()]; }
    init() { this.ui.range = Number(this.cfg.hours) || 24; this.ui.tab ??= 'dev'; }
    getCardSize() { return 12; }
    async load() { const [D, line] = await Promise.all([this.insight(this.ui.range), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const rg = this.seg('range', this.ui.range, { 24: tt('24 Std.'), 72: tt('3 Tage'), 168: tt('7 Tage') }), d = this.data;
      if (!d) return this.head(tt('Analyse'), rg) + this.wait(tt('Verlauf wird ausgewertet …'));
      const X = judge(this.clients(), d.D, this.cfg), N = (k) => X.filter((x) => x.a.cls === k).length, F = this.findings(d.D, d.line, X), tab = this.ui.tab, big = (k, l) => `<div class="tile"><b style="font-size:34px;line-height:1.1">${N(k)}</b><small><span class="key c-${k}"></span>${l}</small></div>`;
      const noSig = X.filter((x) => x.c.kind === 'wlan' && !x.c.r.signal_strength).length, issues = X.filter((x) => x.a.cls === 'crit' || x.a.cls === 'warn'), aps = apStats(X, this.cfg), pk = peakHour(X);
      let body = '';
      if (tab === 'dev') { const L = this.ui.all ? X : issues; body = `${L.length ? `<div class="devs">${L.map((x) => this.dev(x.c, x.a.why.join(' · ') || (x.a.blind ? tt('Signal nicht gemessen') : tt('keine Auffälligkeiten')), '', `<span class="score c-${x.a.cls}"><span>${x.a.score}</span></span>`)).join('')}</div>` : this.fd([{ l: 'good', t: tt('Kein Gerät ist auffällig'), d: tt('Weder schwache Signale noch wiederholte Aussetzer.') }])}<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="all">${this.ui.all ? tt('Nur auffällige') : `${tt('Alle {0} Geräte anzeigen', X.length)}`}</button></div>`; }
      else if (tab === 'net') body = this.fd(F.length ? F : [{ l: 'good', t: tt('Anschluss und Zugangspunkte sind unauffällig'), d: tt('Keine gehäuften Ausfälle, keine Schwäche an der Leitung.') }]);
      else if (tab === 'ap') body = aps.length ? `<div class="tiles aps">${aps.map((p) => { const l = sigLevel(p.s, this.cfg); return `<div class="tile"><b>${esc(p.ap)}</b><small>${plural(p.n, tt('Gerät'), tt('Geräte'))}</small><div style="display:flex;align-items:center;gap:12px;margin-top:18px">${bars(p.s, this.cfg)}<span>${p.s == null ? tt('Signal nicht gemessen') : `${nf(p.s)} dBm, ${l.t}`}</span></div><small style="margin-top:8px">${plural(p.dr, tt('Aussetzer#1'), tt('Aussetzer'))}${p.weak ? ` · ${tt('{0} mit schwachem Signal', p.weak)}` : ''}</small></div>`; }).join('')}</div>` : `<div class="empty">${tt('Keine Mesh-Informationen vorhanden.')}</div>`;
      else { const m = Math.max(...pk.n, 1); body = pk.sum ? `<div class="hours" role="img" aria-label="${tt('Aussetzer nach Uhrzeit')}">${pk.n.map((v, i) => `<i class="${v ? 'on' : ''}" style="height:${v / m * 100}%" title="${tt('{0} bis {1} Uhr: {2}', i, i + 1, v)}"></i>`).join('')}</div><div class="hx"><span>${tt('0 Uhr')}</span><span>6</span><span>12</span><span>18</span><span>24</span></div><p style="margin:18px 0 0">${pk.clear ? `${tt('Die meisten Aussetzer liegen zwischen {0} und {1} Uhr ({2} von {3}).', pk.best, (pk.best + 2) % 24, pk.val, pk.sum)}` : `${tt('{0} Aussetzer, über den Tag verteilt. Ein festes Zeitmuster ist nicht zu erkennen.', pk.sum)}`}</p>` : this.fd([{ l: 'good', t: tt('Keine Aussetzer im Zeitraum'), d: tt('Für ein Zeitmuster gibt es nichts auszuwerten.') }]); }
      return `${this.head(tt('Analyse'), rg, `${tt('{0} ausgewertet', plural(X.length, tt('Gerät'), tt('Geräte')))}`)}
      <div class="tiles">${big('crit', tt('schlecht'))}${big('warn', tt('beobachten'))}${big('good', tt('stabil'))}${N('none') ? big('none', tt('ohne Signalwert')) : ''}</div>
      <div style="margin:30px 0 20px">${this.chips('tab', tab, [['dev', tt('Geräte#T'), issues.length], ['net', tt('Netz'), F.length], ['ap', tt('Zugangspunkte')], ['time', tt('Uhrzeiten')]])}</div>${body}
      ${noSig && (tab === 'dev' || tab === 'ap') ? this.note(`${tt('<b>Für {0} fehlt die Signalstärke.</b> Einschalten kannst du sie in der Karte „Geräteverwaltung“ unter „Aufräumen“.', plural(noSig, tt('WLAN-Gerät'), tt('WLAN-Geräte')))}`) : ''}
      <div class="cap" style="margin-top:22px">${tt('Als Aussetzer zählt, wenn ein Gerät weniger als {0} Minuten offline war. Ganz kurze Unterbrechungen sieht Home Assistant nicht.', nf(this.cfg.short_drop ?? 30))}</div>`;
    }
  }

  /* ───────────── 7 · Aktivität ───────────── */
  class Activity extends Card {
    get vendors() { return true; }
    static get form() { return [{ name: 'ignore', selector: { entity: { multiple: true, filter: { integration: 'fritz', domain: 'device_tracker' } } } }]; }
    async load() { const [D, line] = await Promise.all([this.insight(24), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const cl = this.clients(), d = this.data, on = cl.filter((c) => c.online).length;
      if (!d) return this.head(tt('Aktivität')) + this.wait();
      const { D, line } = d, n = 96, w = (D.t1 - D.t0) / n, cnt = Array.from({ length: n }, (_, i) => { const t = D.t0 + (i + .5) * w; return [t, cl.reduce((q, c) => { const r = D.dev[c.key]?.rows || []; let s = null; for (const x of r) { if (x.t > t) break; s = x.s; } return q + (s === 'home'); }, 0)]; });
      const V = cnt.map((x) => x[1]), nw = newDevices(this.hass, this.m, this.box, cl);
      const ev = [...line.ev.filter((e) => e.t > D.t0).map((e) => ({ t: e.t, c: e.auto ? '' : 'warn', x: e.auto ? tt('Automatische Neuverbindung') : tt('Internet neu verbunden') })), ...D.net.map((e) => ({ t: e.t, c: 'crit', x: `${tt('{0} Geräte gleichzeitig weg', e.n)}` }))];
      for (const c of cl) { const h = D.dev[c.key]; if (!h) continue; const skip = new Set(dropsOf(h.rows, (this.cfg.short_drop ?? 30) * MIN).flatMap((x) => [x.t, x.t + x.dur])); h.rows.forEach((r, i) => { const p = h.rows[i - 1]; if (!p || skip.has(r.t) || r.s === p.s) return; if (r.s === 'home' && p.s === 'not_home') ev.push({ t: r.t, c: 'good', x: `${tt('{0} ist online', c.name)}` }); else if (r.s === 'not_home' && p.s === 'home') ev.push({ t: r.t, c: '', x: `${tt('{0} ist offline', c.name)}` }); }); }
      ev.sort((a, b) => b.t - a.t);
      const top = cl.map((c) => ({ c, v: D.dev[c.key]?.today || 0, s: D.dev[c.key]?.share ?? 100 })).filter((x) => x.v > 0 && x.s < 90).sort((a, b) => b.v - a.v).slice(0, 5), mx = top[0]?.v || 1;
      return `${this.head(tt('Aktivität'), '', tt('letzte 24 Stunden'))}
      <div class="flow k1"><div class="big" style="color:var(--tx)">${on}<small>${tt('Geräte online')}</small></div>${cl.some((c) => known(D.dev[c.key])) ? `${spark(cnt, 'k1', 400, 70, 0, Math.max(...V) * 1.1)}<div class="hx"><span>${fTime(D.t0)}</span><span>${tt('zwischen {0} und {1}', Math.min(...V), Math.max(...V))}</span><span>${tt('jetzt')}</span></div>` : ''}</div>
      ${nw.length ? sec(tk('Neu im Netz'), `<div class="devs">${nw.slice(0, 4).map((x) => this.dev(x.c, `${tt('{0} · seit {1}', idText(this.who(x.c), x.c.name), fDate(x.t))}`, '')).join('')}</div>`, tt('letzte 7 Tage')) : ''}
      ${top.length ? sec(tk('Heute online'), top.map((x) => `<div style="margin-top:14px"><div style="display:flex;gap:12px;margin-bottom:7px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.c.name)}</span><span class="cap" style="margin-left:auto;white-space:nowrap">${fDur(x.v)}</span></div><div class="meter k1" style="margin:0"><i style="width:${x.v / mx * 100}%"></i></div></div>`).join(''), tt('ohne Dauergeräte')) : ''}
      ${sec(tk('Ereignisse'), ev.length ? `<div class="feed">${ev.slice(0, this.ui.more ? 40 : 6).map((e) => `<div class="ev ${e.c}"><span>${esc(e.x)}</span><span class="cap">${fTime(e.t)}</span></div>`).join('')}</div>${ev.length > 6 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? tt('Weniger anzeigen') : tt('Mehr anzeigen')}</button></div>` : ''}` : `<div class="cap">${tt('Keine Ereignisse.')}</div>`)}`;
    }
  }

  const wstd = (x) => { const k = String(x || '').toLowerCase().replace(/^802\.11/, ''), n = { be: 7, ax: 6, ac: 5, n: 4 }[k.split(/[\s,/+]+/).pop()]; return !k ? '' : n ? `Wi-Fi ${n}` : `802.11${k}`; };

  /* ───────────── 8 · Steuerung ───────────── */
  const SECT = () => ({ wifi: tt('WLAN'), guest: tt('Gäste-WLAN QR-Code'), access: tt('Internetzugang'), ports: tt('Portfreigaben'), calls: tt('Rufumleitungen'), dial: tt('Anrufen') });
  class Control extends Card {
    static get form() { return [{ name: 'sections', selector: opts(SECT(), true) }]; }
    getCardSize() { return 10; }
    top(t, sub) { return `<div class="hd"><div><h2>${t}</h2><div class="cap">${sub}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="${tt('Schließen')}">${icon('x')}</button></div>`; }
    modal() {
      const armed = (id) => this.ui.arm === id, go = (id, l, q, pri = 'pri') => `<button class="btn ${armed(id) ? 'arm' : pri}" data-k="b-${id}" data-act="${id}">${armed(id) ? q : l}</button>`, bad_ = this.failNote();
      if (this.ui.m === 'gpw') return `${this.top(tt('Gäste-Passwort'), tt('Gilt für das Gäste-WLAN deiner FRITZ!Box'))}${this.ui.ok ? this.note(`${tt('<b>Passwort geändert.</b> {0}', this.ui.ok === 'auto' ? tt('Das neue Passwort steckt im QR-Code für Gäste. Er wird kurz danach aktualisiert.') : tt('Verbundene Gäste müssen es neu eingeben.'))}`) : `<div class="edit"><input name="gp" data-k="gp" placeholder="${tt('Neues Passwort, 8 bis 63 Zeichen')}" aria-label="${tt('Neues Gäste-Passwort')}" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="63"></div><div class="btns">${go('gpwset', tt('Übernehmen'), tt('Wirklich ändern?'))}${go('gpwauto', tt('Zufällig erzeugen'), tt('Wirklich ersetzen?'), '')}</div>${this.note(tt('Das bisherige Passwort gilt danach nicht mehr.'))}`}${bad_}`;
      if (this.ui.m === 'dial') return `${this.top(tt('Nummer anrufen'), tt('Zum Beispiel ein eigenes Telefon klingeln lassen'))}<div class="edit"><label>${tt('Rufnummer, auch intern')}<input name="dn" data-k="dn" type="tel" placeholder="**611" autocomplete="off"></label><label>${tt('Sekunden')}<input name="ds" data-k="ds" type="number" inputmode="numeric" min="1" max="300" value="15"></label></div><div class="btns">${go('dialgo', this.ui.ok === 'dial' ? tt('Es klingelt …') : tt('Anrufen'), tt('Wirklich anrufen?'))}</div>${this.note(tt('Dafür muss in der FRITZ!Box die Wählhilfe eingeschaltet und ein Telefon dafür ausgewählt sein. Für Anrufe nach draußen können Kosten entstehen.'))}${bad_}`;
      return null;
    }
    act(a, v, el) {
      const val = (n) => this.shadowRoot.querySelector(`[name=${n}]`)?.value.trim() || '', stop = (t) => { this.fail = t; this.draw(); };
      const srv = (name, data, ok) => { this.fail = null; this.ui.ok = ok; this.draw(); return Promise.resolve(this.hass.callService('fritz', name, data)).then(() => { if (ok === 'dial') { this.ui.ok = ''; } this.draw(); }, (e) => { this.ui.ok = ''; stop(e?.message || String(e)); }); };
      if (a === 'm') { this.fail = null; this.ui.ok = ''; this.ui.arm = null; this.ui.m = v; this.draw(); }
      else if (a === 'gpwset' || a === 'gpwauto') {
        const p = val('gp'), g = this.m.nodes.find((n) => n.r.guest_qr) || this.box;
        if (a === 'gpwset' && (p.length < 8 || p.length > 63)) { stop(tt('Das Passwort braucht 8 bis 63 Zeichen.')); return; }
        if (this.arm(a)) srv('set_guest_wifi_password', { device_id: g.id, ...(a === 'gpwset' ? { password: p } : {}) }, a === 'gpwset' ? 'set' : 'auto'); else { this.fail = null; this.draw(); }
      } else if (a === 'dialgo') {
        const n = val('dn'), t = Number(val('ds')) || 15;
        if (this.ui.ok === 'dial') return;
        if (!/^[+*#\d][\d\s*#/()-]*$/.test(n)) { stop(tt('Bitte eine gültige Rufnummer eingeben.')); return; }
        if (t < 1 || t > 300) { stop(tt('Bitte 1 bis 300 Sekunden eingeben.')); return; }
        if (this.arm(a)) srv('dial', { device_id: this.box.id, number: n.replace(/[\s/()-]/g, ''), max_ring_seconds: t }, 'dial'); else { this.fail = null; this.draw(); }
      } else super.act(a, v, el);
    }
    html() {
      const S = this.hass.states, show = (k) => !this.cfg.sections?.length || this.cfg.sections.includes(k), nodes = this.cfg.box ? [this.box] : this.m.nodes;
      const of = (role) => nodes.flatMap((n) => n.all.filter((e) => e.role === role && S[e.id]).map((e) => ({ id: e.id, a: S[e.id].attributes, s: S[e.id], node: n })));
      const short = (x) => { const f = x.a.friendly_name || x.id; return f.startsWith(x.node.name) ? f.slice(x.node.name.length).trim() || f : f; }, grid = (a, row) => a.length ? `<div class="tgs ${row ? 'w' : ''}">${a.join('')}</div>` : '';
      const W = of('wifi'), multi = new Set(W.map((x) => x.node.id)).size > 1, wifi = show('wifi') ? W.map((x) => this.toggle(x.id, short(x), multi ? x.node.name : wstd(x.a.standard), 'wifi')) : [];
      const det = W.length && show('wifi') ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="wd">${icon('info')}${this.ui.wd ? tt('WLAN-Details ausblenden') : tt('WLAN-Details')}</button></div>${this.ui.wd ? `<div class="devs" style="margin-top:14px">${W.map((x) => `<div class="dev" data-k="w-${esc(x.id)}"><span class="m"><b>${esc(short(x))}</b><span class="cap wr">${[multi && esc(x.node.name), esc(wstd(x.a.standard)) || tt('Funkstandard unbekannt'), x.a.bssid && `BSSID ${esc(x.a.bssid)}`, `${tt('MAC-Filter {0}', x.a.mac_address_control === true ? tt('aktiv') : x.a.mac_address_control === false ? tt('aus') : tt('unbekannt'))}`].filter(Boolean).join(`<br>`)}</span></span></div>`).join('')}</div>` : ''}` : '';
      const qr = show('guest') ? of('guest_qr')[0] : null, pic = qr && !bad(qr.s.state) && qr.a.entity_picture;
      const cl = clientList(this.hass, this.m).filter((c) => c.r.internet_access), locked = cl.filter((c) => c.access === 'off'), q = (this.ui.q || '').toLowerCase().trim();
      const vis = q ? cl.filter((c) => c.name.toLowerCase().includes(q)) : this.ui.more ? cl : [...locked, ...cl.filter((c) => c.access !== 'off')].slice(0, 4);
      const acc = show('access') && cl.length ? sec(tk('Internetzugang'), `${cl.length > 4 ? `<input type="search" placeholder="${tt('Gerät suchen')}" aria-label="${tt('Gerät suchen')}" style="margin:0 0 14px">` : ''}${grid(vis.map((c) => this.toggle(c.r.internet_access, c.name, '', 'user', 'rw')), 1)}${!q && cl.length > 4 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? tt('Weniger anzeigen') : `${tt('Alle {0} anzeigen', cl.length)}`}</button></div>` : ''}`, locked.length ? plural(locked.length, tt('Gerät gesperrt'), tt('Geräte gesperrt')) : tt('niemand gesperrt')) : '';
      const names = new Map(clientList(this.hass, this.m).map((c) => [c.ip, c.name])), host = (ip) => names.has(ip) ? `${names.get(ip)} (${ip})` : ip;
      const ports = show('ports') ? of('port').map((x) => this.toggle(x.id, x.a.description || short(x), `${x.a.protocol || ''} ${x.a.external_port ?? '?'} → ${x.a.internal_ip ? `${host(x.a.internal_ip)}:` : ''}${x.a.internal_port ?? '?'}`.trim(), 'port', 'rw')) : [];
      const calls = show('calls') ? of('deflection').map((x) => this.toggle(x.id, x.a.number ? `${tt('Anrufe an {0}', x.a.number)}` : short(x), x.a.deflection_to_number ? `${tt('an {0}', x.a.deflection_to_number)}` : '', 'phone', 'rw')) : [];
      const pw = show('guest') && this.admin && this.hass.services?.fritz?.set_guest_wifi_password && W.some((x) => /guest|gast/i.test(`${x.id} ${this.hass.entities[x.id]?.translation_key || ''}`)) ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="m" data-v="gpw">${icon('wifi')}${tt('Gäste-Passwort ändern')}</button></div>` : '';
      const dial = show('dial') && this.hass.services?.fritz?.dial ? sec(tk('Telefon'), `<div class="cap">${tt('Die FRITZ!Box ruft eine Nummer an und legt nach der gewählten Zeit auf.')}</div><div class="btns" style="margin-top:14px"><button class="btn" data-act="m" data-v="dial">${icon('phone')}${tt('Nummer anrufen')}</button></div>`) : '';
      const guest = pic ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="qr">${icon('eye')}${this.ui.qr ? tt('QR-Code ausblenden') : tt('QR-Code für Gäste')}</button></div>${this.ui.qr ? `<img class="qr" alt="${tt('QR-Code für das Gäste-WLAN')}" src="${esc(this.hass.hassUrl ? this.hass.hassUrl(pic) : pic)}">` : ''}` : '';
      const body = `${sec(tk('WLAN'), wifi.length || guest || pw ? `${grid(wifi)}${det}${guest}${pw}` : '', '', wifi.length)}${acc}${sec(tk('Portfreigaben'), grid(ports, 1), '', ports.length)}${sec(tk('Rufumleitungen'), grid(calls, 1), '', calls.length)}${dial}`;
      return this.head(tt('Steuerung')) + this.failNote() + (body || `<div class="empty">${tt('Keine schaltbaren Entitäten gefunden.')}</div>`);
    }
  }

  /* ───────────── 9 · Geräte ───────────── */
  class System extends Card {
    html() {
      const nodes = this.cfg.box ? [this.box] : this.m.nodes, on = clientList(this.hass, this.m).filter((c) => c.online), upd = nodes.filter((n) => this.st('update', n)?.state === 'on').length;
      return `${this.head(tt('Box und Repeater'), upd ? pill('warn', plural(upd, tt('Update'), tt('Updates'))) : nodes.some((n) => !bad(this.st('update', n)?.state)) ? pill('good', tt('Aktuell')) : '')}${nodes.map((n) => {
        const u = this.st('update', n), T = num(this.st('cpu_temperature', n)), b = this.st('device_uptime', n), c = on.filter((x) => x.ap === n.name), up = mesh.v?.up[n.name], ch = mesh.v?.chans[n.name], url = /^https?:\/\//.test(n.dev?.configuration_url || '') ? n.dev.configuration_url : '', v = esc(u?.attributes.installed_version || n.dev?.sw_version);
        const many = nodes.length > 1, shut = many && isShut(`u|${n.id}`), nm = many ? foldBtn(`u|${n.id}`, `<b>${esc(n.name)}</b>`, shut) : `<b>${esc(n.name)}</b>`;
        return `<div class="unit ${shut ? 'shut' : ''}" data-k="${esc(n.id)}"><div class="t">${icon('box')}<div>${nm}${n.dev?.model && n.dev.model !== n.name ? `<div class="cap">${esc(n.dev.model)}</div>` : ''}</div></div>
        ${shut ? '' : `<div class="tiles">${tile('FRITZ!OS', v, u?.state === 'on' ? `${tt('{0} verfügbar', esc(u.attributes.latest_version || tt('Update')))}` : '')}${T != null ? tile('CPU', `${nf(T)} ${esc(this.st('cpu_temperature', n).attributes.unit_of_measurement || '°C')}`) : ''}${b && !bad(b.state) ? tile(tt('Läuft seit'), fDur(since(b.state))) : ''}${c.length ? tile(tt('Verbunden'), plural(c.length, tt('Gerät'), tt('Geräte'))) : ''}${up ? tile(tt('Angebunden über'), up.lan ? 'LAN' : esc(up.band) || tt('WLAN'), [esc(up.to), up.rate && fRate(up.rate), up.sig != null && `${nf(up.sig)} dBm`].filter(Boolean).join(' · ')) : ''}${ch ? tile(tt('WLAN-Kanäle'), Object.values(ch).map(esc).join(' / '), Object.keys(ch).map(esc).join(' / ')) : ''}</div>
        <div class="btns">${u?.state === 'on' ? `<button class="btn" data-act="more" data-v="${esc(n.r.update)}">${icon('down')}${tt('Update ansehen')}</button>` : ''}${this.armBtn(n.r.reboot, 'power', tt('Neu starten'), tt('Jetzt neu starten?'))}${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noreferrer noopener">${icon('out')}${tt('Oberfläche')}</a>` : ''}</div>`}</div>`;
      }).join('')}${this.failNote()}`;
    }
  }

  /* ───────────── 10 · Geräteverwaltung ───────────── */
  class Devices extends Card {
    get vendors() { return true; }
    init() { this.ui.tab ??= 'unclear'; this.ui.stale ??= '30'; this.ui.sort ??= 'name'; this.pick = new Set(); }
    getCardSize() { return 14; }
    async load() {
      const off = clientList(this.hass, this.m).filter((c) => !c.online), t1 = Date.now(), t0 = t1 - 90 * DAY;
      const [reg, labels, h] = await Promise.all([this.hass.callWS({ type: 'config/entity_registry/list' }), this.hass.callWS({ type: 'config/label_registry/list' }).catch(() => []), history(this.hass, off.map((c) => c.tracker), t0, t1).catch(() => ({}))]);
      knownLabel = labels.find((l) => variants('Bekannt').includes(l.name))?.label_id || knownLabel; fixedLabel = labels.find((l) => variants('Feste IP').includes(l.name))?.label_id || fixedLabel;
      const last = {}; let from = t1;
      for (const c of off) { const r = h[c.tracker] || []; if (r.length) from = Math.min(from, r[0].t); let t = null; r.forEach((x, i) => { if (x.s === 'home') t = r[i + 1]?.t ?? t1; }); last[c.key] = t; }
      return { reg: reg.filter((e) => e.platform === 'fritz'), foreign: new Set(reg.filter((e) => e.platform !== 'fritz' && e.device_id).map((e) => e.device_id)), last, from };
    }
    lastSeen(c) { const a = c.last ? Date.parse(c.last) : null, b = this.data?.last[c.key]; return Math.max(a || 0, b || 0) || null; }
    orphans() {
      const S = this.hass.states, R = (this.data?.reg || []).filter((e) => !e.disabled_by), dead = R.filter((e) => S[e.entity_id]?.attributes.restored === true);
      // Sind viele Entitäten verwaist, ist eher die Integration gestört. Dann nichts anbieten.
      return { list: dead, safe: R.length > 0 && dead.length / R.length < 0.5 };
    }
    sensors() { return (this.data?.reg || []).filter((e) => e.disabled_by === 'integration' && /_(signal_strength|link_download_rate|link_max_download_rate)$|-link_(noise_margin|attenuation)_(sent|received)$/.test(e.unique_id || '')); }
    async bulk(id, items, fn) {
      if (this.ui.prog || !this.arm(id)) { this.draw(); return; }
      this.fail = null; this.ui.res = null; let ok = 0; const bad_ = [];
      for (const it of items) { this.ui.prog = `${tt('{0} von {1}', ok + bad_.length + 1, items.length)}`; this.draw(); try { await fn(it); ok++; } catch (e) { bad_.push(e?.message || String(e)); } }
      this.ui.prog = null; this.ui.res = { id, ok, n: items.length, err: bad_[0] }; this.pick.clear(); this.loaded = 0; this.busy = false; this.draw(); this.maybeLoad(true);
    }
    act(a, v, el) {
      const W = (m) => this.hass.callWS(m);
      if (a === 'pick') { this.pick.has(v) ? this.pick.delete(v) : this.pick.add(v); this.draw(); }
      else if (a === 'stale' || a === 'tab') { this.pick.clear(); this.ui[a] = v; this.draw(); }
      else if (a === 'pickall') { const L = this.staleList(); const all = L.every((c) => this.pick.has(c.key)); L.forEach((c) => all ? this.pick.delete(c.key) : this.pick.add(c.key)); this.draw(); }
      else if (a === 'off') this.bulk('off', this.staleList().filter((c) => this.pick.has(c.key)).map((c) => c.key), async (k) => {
        // Teilt sich das Gerät den Eintrag mit einer anderen Integration, nur die FRITZ!-Entitäten abschalten
        if (this.data.foreign.has(k) || !this.hass.devices?.[k]) { for (const e of this.data.reg.filter((x) => (x.device_id === k || x.entity_id === k) && !x.disabled_by)) await W({ type: 'config/entity_registry/update', entity_id: e.entity_id, disabled_by: 'user' }); }
        else await W({ type: 'config/device_registry/update', device_id: k, disabled_by: 'user' });
      });
      else if (a === 'orph') this.bulk('orph', this.orphans().safe ? this.orphans().list : [], (e) => W({ type: 'config/entity_registry/remove', entity_id: e.entity_id }));
      else if (a === 'sens') this.bulk('sens', this.sensors(), (e) => W({ type: 'config/entity_registry/update', entity_id: e.entity_id, disabled_by: null }));
      else if (a === 'back') this.ws({ type: 'config/device_registry/update', device_id: v, disabled_by: null }).then(() => this.maybeLoad(true));
      else super.act(a, v, el);
    }
    staleList() {
      const lim = Number(this.ui.stale) * DAY;
      return clientList(this.hass, this.m).filter((c) => !c.online && !bad(c.state)).map((c) => ({ ...c, seen: this.lastSeen(c) })).filter((c) => !c.seen || Date.now() - c.seen > lim).sort((a, b) => (a.seen || 0) - (b.seen || 0));
    }
    go(id, label, ask, n, pri = '') { const p = this.ui.prog; return `<button class="btn ${this.ui.arm === id ? 'arm' : pri}" data-k="go-${id}" data-act="${id}" ${!n || p ? 'disabled' : ''}>${this.ui.arm === id ? ask : label}</button>`; }
    clean() {
      if (!this.data) return this.wait(tt('Entitäten werden geprüft …'));
      if (!this.admin) return this.note(tt('Aufräumen können nur Benutzer mit Administratorrechten.'));
      const L = this.staleList(), P = L.filter((c) => this.pick.has(c.key)).length, O = this.orphans(), Q = this.sensors(), D = Object.values(this.hass.devices || {}).filter((d) => d.disabled_by === 'user' && d.model === TRACKED), url = this.box.dev?.configuration_url, R = this.ui.res;
      const N = { off: [tt('Gerät'), tt('Geräte'), tt('deaktiviert')], orph: [tt('Entität'), tt('Entitäten'), tt('gelöscht')], sens: [tt('Sensor'), tt('Sensoren'), tt('eingeschaltet')] };
      return `${this.ui.prog ? this.note(`${tt('<b>In Arbeit:</b> {0}', this.ui.prog)}`) : R ? this.note(`<b>${plural(R.ok, N[R.id][0], N[R.id][1])} ${N[R.id][2]}.</b>${R.ok < R.n ? ` ${tt('{0} nicht: {1}', R.n - R.ok, esc(R.err))}` : ''}${R.id === 'sens' && R.ok ? tt(' Home Assistant lädt die Integration in etwa 30 Sekunden neu.') : ''}`) : ''}
      ${sec(tk('Lange nicht gesehen'), `${this.chips('stale', this.ui.stale, [['7', tt('7 Tage')], ['30', tt('30 Tage')], ['90', tt('90 Tage')]])}
        ${L.length ? `<div class="devs" style="margin-top:14px">${L.map((c) => `<button class="dev" data-k="p-${esc(c.key)}" role="checkbox" aria-checked="${this.pick.has(c.key)}" data-act="pick" data-v="${esc(c.key)}"><span class="chk">${icon('tick')}</span><span class="m"><b>${esc(c.name)}</b><span class="cap wr">${esc(c.seen ? `${tt('zuletzt vor {0}', fDur(Date.now() - c.seen))}` : `${tt('kein Kontakt in den aufgezeichneten {0}', plural(Math.max(1, Math.floor((Date.now() - this.data.from) / DAY)), tt('Tag'), tt('Tagen')))}`)}${this.who(c).maker ? ` · ${esc(this.who(c).maker)}` : ''}</span></span></button>`).join('')}</div>
        <div class="btns" style="margin-top:16px">${this.go('off', P ? `${tt('{0} deaktivieren', plural(P, tt('Gerät'), tt('Geräte')))}` : tt('Deaktivieren'), `${tt('{0} wirklich deaktivieren?', plural(P, tt('Gerät'), tt('Geräte')))}`, P, 'pri')}<button class="btn" data-act="pickall">${P === L.length ? tt('Keine auswählen') : tt('Alle auswählen')}</button></div>` : `<div class="cap" style="margin-top:14px">${tt('Kein Gerät ist so lange offline.')}</div>`}
        ${this.note(`${tt('<b>Deaktivieren lässt sich rückgängig machen.</b> Das Gerät und seine Entitäten verschwinden aus Home Assistant. Endgültig löschst du es in der FRITZ!Box unter Heimnetz → Netzwerk. Home Assistant entfernt es danach von selbst.')}${/^https?:/.test(url || '') ? ` <a href="${esc(url)}" target="_blank" rel="noreferrer noopener" style="color:var(--ac)">${tt('FRITZ!Box öffnen')}</a>` : ''}`)}`, L.length ? plural(L.length, tt('Gerät'), tt('Geräte')) : '')}
      ${sec(tk('Verwaiste Entitäten'), !O.list.length ? `<div class="cap">${tt('Keine gefunden.')}</div>` : !O.safe ? this.note(`${tt('{0} gerade ohne Daten. Das sieht nach einer Störung der Integration aus, deshalb ist Löschen gesperrt.', plural(O.list.length, tt('Entität ist'), tt('Entitäten sind')))}`) : `<div class="cap">${tt('Die Integration liefert sie nicht mehr. Einstellungen dieser Entitäten gehen beim Löschen verloren.')}</div><ul style="margin-top:10px">${O.list.slice(0, 8).map((e) => `<li>${esc(this.hass.states[e.entity_id]?.attributes.friendly_name || e.entity_id)}<div class="cap" style="overflow-wrap:anywhere">${esc(e.entity_id)}</div></li>`).join('')}</ul>${O.list.length > 8 ? `<div class="cap">${tt('und {0} weitere', O.list.length - 8)}</div>` : ''}<div class="btns" style="margin-top:16px">${this.go('orph', `${tt('{0} löschen', plural(O.list.length, tt('Entität'), tt('Entitäten')))}`, tt('Endgültig löschen?'), O.list.length)}</div>`)}
      ${Q.length ? sec(tk('Sensoren für die Analyse'), `<div class="cap">${tt('Signalstärke, Linkrate und Leitungswerte sind ab Werk ausgeschaltet. Ohne sie kann die Analyse nur Aussetzer bewerten. Mehr Sensoren bedeuten auch mehr Daten in der Datenbank.')}</div><div class="btns" style="margin-top:16px">${this.go('sens', `${tt('{0} einschalten', plural(Q.length, tt('Sensor'), tt('Sensoren')))}`, `${tt('{0} jetzt einschalten?', Q.length)}`, Q.length)}</div>`) : ''}
      ${D.length ? sec(tk('Deaktivierte Geräte'), `<div class="devs">${D.map((d) => `<div class="dev" data-k="x-${esc(d.id)}"><span class="m"><b>${esc(d.name_by_user || d.name)}</b><span class="cap">${tt('deaktiviert')}</span></span><button class="btn" data-act="back" data-v="${esc(d.id)}">${tt('Zurückholen')}</button></div>`).join('')}</div>`, String(D.length)) : ''}`;
    }
    html() {
      const all = clientList(this.hass, this.m).map((c) => ({ ...c, i: this.who(c), seen: c.online ? Date.now() : this.lastSeen(c) })), un = all.filter((c) => c.i.unclear), t = this.ui.tab, q = (this.ui.q || '').toLowerCase().trim();
      if (!all.length) return this.head(tt('Geräteverwaltung')) + `<div class="empty">${tt('Keine Geräte gefunden. Schalte in den Optionen der Integration die Netzwerkgeräte-Verfolgung ein.')}</div>`;
      const when = (c) => c.online ? `${tt('Online')}${c.ap !== UNKNOWN_AP ? ` ${tt('über {0}', c.ap)}` : ''}` : c.seen ? `${tt('Zuletzt vor {0}', fDur(Date.now() - c.seen))}${c.ap !== UNKNOWN_AP ? ` ${tt('über {0}', c.ap)}` : ''}` : tt('Offline');
      const row = (c) => `<button class="dev ${c.online ? '' : 'off'}" data-k="d-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}"><span class="tagq ${c.i.unclear ? '' : 'k'}">${icon(c.i.unclear ? 'help' : glyph(c, c.i))}</span><span class="m"><b>${esc(c.name)}</b><span class="cap wr">${esc(idText(c.i, c.name))}</span><span class="cap wr">${esc(when(c))}</span></span></button>`;
      const sort = { name: (a, b) => a.name.localeCompare(b.name, LOC, { numeric: true }), maker: (a, b) => (a.i.maker || 'zzz').localeCompare(b.i.maker || 'zzz', LOC) || a.name.localeCompare(b.name, LOC), seen: (a, b) => (b.seen || 0) - (a.seen || 0) }[this.ui.sort];
      const L = (t === 'unclear' ? un : all).filter((c) => !q || [c.name, c.host, c.ip, c.mac, c.i.maker, c.i.hint, c.ap].join(' ').toLowerCase().includes(q)).sort(t === 'unclear' ? (a, b) => b.online - a.online || (b.seen || 0) - (a.seen || 0) : sort);
      const list = (x, n) => `<div class="devs" style="margin-top:18px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${x.slice(0, n).map(row).join('')}</div>`;
      const body = t === 'clean' ? this.clean() : t === 'unclear' ? (un.length ? `<div class="cap">${tt('Namen ohne Aussage oder neu im Netz. Tippe ein Gerät an, um Hersteller, Zeiten und Zugangspunkte zu sehen. Benennst du es um oder markierst es als bekannt, verschwindet es hier.')}</div>${list(L, 1e9)}` : this.fd([{ l: 'good', t: tt('Alle Geräte sind zugeordnet'), d: tt('Neue oder namenlose Geräte tauchen hier automatisch auf.') }]))
        : `<input type="search" placeholder="${tt('Name, Hersteller, IP oder MAC')}" aria-label="${tt('Geräte suchen')}" style="margin:0 0 12px">${this.seg('sort', this.ui.sort, { name: tt('Name'), maker: tt('Hersteller'), seen: tt('Zuletzt') })}${list(L, this.ui.more || q ? 1e9 : 12)}${!q && L.length > 12 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? tt('Weniger anzeigen') : `${tt('Alle {0} anzeigen', L.length)}`}</button></div>` : ''}${L.length ? '' : `<div class="empty">${tt('Kein Gerät passt zur Suche.')}</div>`}`;
      return `${this.head(tt('Geräteverwaltung'), '', `${tt('{0} im Netz, {1} noch unklar', plural(all.length, tt('Gerät'), tt('Geräte')), nf(un.length))}`)}<div style="margin-bottom:22px">${this.chips('tab', t, [['unclear', tt('Unklar'), un.length], ['all', tt('Alle'), all.length], ['clean', tt('Aufräumen')]])}</div>${body}${t === 'clean' ? this.failNote() : ''}`;
    }
  }

  // Liest „192.168.178.50 Drucker“, „.50 Drucker“ und kopierte Tabellen, bei denen der Name in der Zeile davor steht
  function parseIps(text, home) {
    const out = {}; let prev = '';
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim(); if (!line) continue;
      const m = /(?:^|[^\d.])((?:\d{1,3}\.){3}\d{1,3})(?![\d.])/.exec(line) || /^\.(\d{1,3})(?!\d)/.exec(line);
      const name = (m ? line.replace(m[1].includes('.') ? m[1] : m[0], ' ') : line).replace(/([0-9a-f]{2}[:-]){5}[0-9a-f]{2}/gi, ' ').replace(/[\t;,|]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:=\-–]+|[\s:=\-–]+$/g, '').slice(0, 60);
      if (!m) { if (name) prev = name; continue; }
      const ip = m[1].includes('.') ? m[1] : `${home}.${m[1]}`, q = ip.split('.').map(Number);
      if (q.every((x) => x <= 255) && q[3] >= 1 && q[3] <= 254) out[ip] = name || prev || tt('Fest vergeben');
      prev = '';
    }
    return out;
  }

  /* ───────────── 11 · IP-Adressen ───────────── */
  class Ips extends Card {
    static get form() { return [{ name: 'dhcp_start', selector: num_(1, 254) }, { name: 'dhcp_end', selector: num_(1, 254) }, { name: 'reserved', selector: { object: {} } }]; }
    get vendors() { return true; }
    init() { this.ui.f ??= 'all'; }
    getCardSize() { return 16; }
    range() {
      const o = (v) => { const n = Number(String(v ?? '').split('.').pop()); return v != null && v !== '' && n >= 1 && n <= 254 ? n : null; }, d = book.v?.dhcp, a = o(this.cfg.dhcp_start), b = o(this.cfg.dhcp_end), cfg = a != null && b != null, x = cfg ? a : o(d?.a) ?? 20, y = cfg ? b : o(d?.b) ?? 200;
      return { a: Math.min(x, y), b: Math.max(x, y), set: cfg || !!d, cfg };
    }
    every() { return HOUR; }
    // Fehlt zu einem Gerät die Adresse, steht die letzte oft noch im Verlauf
    async load() {
      const L = clientList(this.hass, this.m).filter((c) => !c.ip).slice(0, 40); if (!L.length) return {};
      const h = await history(this.hass, L.map((c) => c.tracker), Date.now() - 30 * DAY), up = {};
      for (const c of L) {
        const rows = h[c.tracker] || []; let e = null; rows.forEach((x, i) => { if (x.s === 'home') e = rows[i + 1]?.t ?? Date.now(); }); if (!e || !c.mac) continue;
        const t = e - 5000, q = await this.hass.callWS({ type: 'history/history_during_period', start_time: new Date(t).toISOString(), end_time: new Date(t + 1000).toISOString(), entity_ids: [c.tracker], include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false }), a = q?.[c.tracker]?.[0]?.a;
        if (a?.ip) up[hex(c.mac)] = { ip: a.ip, ap: a.connected_to || '' };
      }
      if (Object.keys(up).length) await editBook(this.hass, (v) => { for (const [k, x] of Object.entries(up)) v.dev[k] ??= x; });
      return {};
    }
    nets() {
      const M = new Map(), lost = [], split = (ip) => /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})$/.exec(ip || '');
      const put = (ip, e) => { const m = split(ip); if (!m || +m[2] > 255) return false; if (!M.has(m[1])) M.set(m[1], new Map()); const N = M.get(m[1]), o = +m[2]; N.set(o, [...(N.get(o) || []), e]); return true; };
      const seen = new Set(), macs = new Set(), pinned = new Set(); let home = null;
      this.m.nodes.forEach((n) => { (n.dev?.connections || []).forEach(([t, v]) => t === 'mac' && macs.add(hex(v))); const ip = /^https?:\/\/(\d+\.\d+\.\d+\.\d+)/.exec(n.dev?.configuration_url || '')?.[1]; if (ip && !seen.has(ip) && put(ip, { t: 'box', name: n.name, online: true })) { seen.add(ip); if (n === this.box) home = split(ip)[1]; } });
      const late = [];
      clientList(this.hass, this.m).forEach((c) => { macs.add(hex(c.mac)); if (seen.has(c.ip)) return; const e = { t: 'dev', name: c.name, online: c.online, c, key: c.key, mac: hex(c.mac), old: c.ipOld }; if (c.ipOld) late.push([c.ip, e]); else if (!put(c.ip, e)) lost.push(e); });
      // Geräte ohne Entitäten: von der FRITZ!Box ohne IP gemeldet oder in Home Assistant deaktiviert
      Object.values(this.hass.devices || {}).filter((d) => d.model === TRACKED).forEach((d) => { const mac = hex((d.connections || []).find(([t]) => t === 'mac')?.[1]); if (!mac || macs.has(mac)) return; macs.add(mac); const e = { t: 'mem', name: d.name_by_user || d.name || mac, online: false, key: d.id, mac, old: true, dis: !!d.disabled_by }, ip = mesh.v?.H[mac]?.ip || book.v?.dev[mac]?.ip; if (ip) late.push([ip, e]); else lost.push(e); });
      late.forEach(([ip, e]) => { if (!put(ip, e)) lost.push(e); });
      home ??= [...M].sort((a, b) => b[1].size - a[1].size)[0]?.[0] || '192.168.178';
      if (!M.has(home)) M.set(home, new Map());
      const R = { ...(book.v?.res || {}) }, own = this.cfg.reserved; if (own && typeof own === 'object') for (const [k, v] of Object.entries(own)) R[split(k) ? k : `${home}.${k}`] = v;
      for (const [ip, v] of Object.entries(R)) { pinned.add(ip); const m = split(ip); if (m && !M.get(m[1])?.has(+m[2])) put(ip, { t: 'res', name: String(v || tt('Reserviert')), online: null }); }
      // Kennt die Karte die Adresse der Box nicht, gilt .1 als belegt, damit sie nie als frei vorgeschlagen wird
      if (![...M.get(home).values()].some((l) => l.some((e) => e.t === 'box')) && !M.get(home).has(1)) put(`${home}.1`, { t: 'box', name: tt('FRITZ!Box (angenommen)'), online: true });
      return { M, home, lost, pinned };
    }
    // Fenster: Adresse eintragen, mehrere übernehmen, DHCP-Bereich
    modal() {
      const top = (t, sub) => `<div class="hd"><div><h2>${t}</h2><div class="cap">${sub}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="${tt('Schließen')}">${icon('x')}</button></div>`;
      if (this.ui.m === 'dhcp') { const R = this.range(); return `${top(tt('DHCP-Bereich'), tt('Ändert nur die Anzeige, nicht die FRITZ!Box'))}${R.cfg ? this.note(tt('Der Bereich ist im Editor dieser Karte festgelegt. Lösche ihn dort, um ihn hier zu ändern.')) : `<div class="edit"><label>${tt('Von (letzte Zahl)')}<input name="da" type="number" inputmode="numeric" min="1" max="254" value="${R.a}"></label><label>${tt('Bis (letzte Zahl)')}<input name="db" type="number" inputmode="numeric" min="1" max="254" value="${R.b}"></label></div><div class="btns"><button class="btn pri" data-act="dhcpsave">${tt('Speichern')}</button></div>`}${this.note(tt('Den echten Bereich zeigt die FRITZ!Box unter Heimnetz → Netzwerk → Netzwerkeinstellungen in den erweiterten Einstellungen bei IPv4.'))}${this.failNote()}`; }
      if (this.ui.m === 'bulk') return `${top(tt('Feste IPs eintragen'), tt('Eine Adresse pro Zeile'))}<div class="edit"><textarea name="bulk" data-k="bulk" placeholder="${tt('192.168.178.50 Drucker Büro&#10;.51 Kamera Garage')}" aria-label="${tt('Adressen und Namen')}"></textarea></div><div class="btns"><button class="btn pri" data-act="bulksave">${tt('Übernehmen')}</button></div>${this.note(tt('Du kannst die Liste aus der FRITZ!Box unter Heimnetz → Netzwerk kopieren und hier einfügen. MAC-Adressen werden dabei übersprungen. Kontrolliere danach die Namen.'))}${this.failNote()}`;
      const o = Number(this.ui.cell); if (!o) return null;
      const { M, home, lost, pinned } = this.nets(), net = M.has(this.ui.net) ? this.ui.net : home, ip = `${net}.${o}`, l = M.get(net).get(o), R = this.range(), inD = net === home && o >= R.a && o <= R.b;
      if (l) return `${top(ip, esc(l.map((e) => e.name).join(', ')))}<div class="devs">${l.map((e) => e.c ? this.dev(e.c, e.online ? tt('online') : tt('offline'), '') : `<div class="dev"><span class="m"><b>${esc(e.name)}</b><span class="cap wr">${e.t === 'box' ? tt('FRITZ!Box oder Repeater') : e.t === 'res' ? tt('von dir eingetragen') : e.dis ? tt('in Home Assistant deaktiviert, letzte bekannte Adresse') : tt('offline, letzte bekannte Adresse')}</span></span></div>`).join('')}</div>${(pinned.has(ip) && book.v?.res[ip] != null) || l.some((e) => e.old) ? `<div class="btns"><button class="btn" data-act="unres" data-v="${ip}">${tt('Eintrag entfernen')}</button></div>` : ''}${this.failNote()}`;
      return `${top(ip, net !== home ? tt('frei') : inD ? tt('frei, im DHCP-Bereich') : tt('frei, außerhalb des DHCP-Bereichs'))}<div>${tt('{0} Ist sie in der FRITZ!Box schon fest vergeben, trage sie hier ein.', inD ? tt('Die FRITZ!Box kann diese Adresse jederzeit automatisch vergeben.') : tt('Kein bekanntes Gerät nutzt diese Adresse.'))}</div>
        <div class="edit" style="margin-top:18px"><input name="rn" data-k="rn-${o}" placeholder="${tt('Gerätename')}" aria-label="${tt('Gerätename')}" autocomplete="off"><button class="btn pri" data-act="res" data-v="${ip}">${tt('Als vergeben eintragen')}</button></div>
        ${lost.length ? sec(tk('Oder einem Gerät zuordnen'), `<div class="cap" style="margin-bottom:12px">${tt('Diese Geräte kennt die FRITZ!Box, meldet aber keine Adresse.')}</div><div class="devs">${lost.slice(0, 30).map((e) => `<button class="dev" data-k="l-${e.mac}" data-act="assign" data-v="${e.mac}"><span class="m"><b>${esc(e.name)}</b><span class="cap">${esc(oui.map[e.mac.slice(0, 6)] || e.mac.replace(/(..)(?=.)/g, '$1:'))}</span></span></button>`).join('')}</div>`) : ''}${this.failNote()}`;
    }
    html() {
      const { M, home, lost, pinned } = this.nets(), net = M.has(this.ui.net) ? this.ui.net : home, N = M.get(net), R = this.range(), isHome = net === home, inD = (o) => isHome && o >= R.a && o <= R.b;
      const fixed = (e, o) => e.t === 'box' || e.t === 'res' || (isHome && !inD(o)) || pinned.has(`${net}.${o}`) || isFixed(this.hass, e.key);
      const at = (o) => { const l = N.get(o); if (!l) return null; const on = l.filter((e) => e.online !== false), m = (on.length ? on : l)[0]; return { o, l, m, dup: l.filter((e) => e.t === 'dev' && e.online).length > 1, fix: l.some((e) => (e.online || !on.length || pinned.has(`${net}.${o}`)) && fixed(e, o)), box: l.some((e) => e.t === 'box'), gone: !on.length }; };
      const A = Array.from({ length: 254 }, (_, i) => at(i + 1)), used = A.filter(Boolean), free = A.map((x, i) => x ? 0 : i + 1).filter(Boolean), fD = free.filter(inD), fO = free.filter((o) => !inD(o)), size = R.b - R.a + 1, full = (size - fD.length) / size * 100, dups = used.filter((x) => x.dup);
      const pad = (o) => `.${o}`, F = this.ui.f, q = (this.ui.q || '').toLowerCase().trim(), sel = Number(this.ui.cell) || 0;
      const cell = (o) => {
        if (o === 0 || o === 255) return `<span class="ipc"><i class="no">${o}</i></span>`;
        const x = A[o - 1], cl = !x ? '' : x.dup ? 'dup' : x.box ? 'box' : `${x.fix ? 'fix' : 'dyn'} ${x.gone ? 'gone' : ''}`, t = x ? `${x.l.map((e) => e.name).join(', ')}${x.gone ? tt(', offline') : ''}` : tt('frei');
        return `<button class="ipc ${inD(o) ? 'd' : ''} ${isHome && o === R.a ? 'd0' : ''} ${isHome && o === R.b ? 'd1' : ''}" data-act="cell" data-v="${o}" aria-pressed="${sel === o}" title="${net}.${o}: ${esc(t)}" aria-label="${net}.${o}, ${esc(t)}"><i class="${cl}">${o}</i></button>`;
      };
      const hit = (x) => (F === 'all' || F === 'free' ? F === 'all' : F === 'fix' ? x.fix : F === 'dyn' ? !x.fix : x.gone) && (!q || `${net}.${x.o} ${x.l.map((e) => `${e.name} ${e.c?.mac || ''} ${e.c ? this.who(e.c).maker : ''}`).join(' ')}`.toLowerCase().includes(q));
      const row = (x) => {
        const e = x.m, i = e.c && this.who(e.c), old = x.l.filter((y) => y !== e), k = x.dup ? 'c-crit' : x.box ? '' : x.fix ? 'k3' : 'k1', can = e.key && this.admin && this.hass.devices?.[e.key] && (inD(x.o) || !isHome) && !pinned.has(`${net}.${x.o}`), mk = e.key && isFixed(this.hass, e.key);
        const info = [e.t === 'box' ? tt('FRITZ!Box oder Repeater') : e.t === 'res' ? tt('von dir eingetragen') : e.t === 'mem' ? (e.dis ? tt('deaktiviert') : tt('offline')) : i.maker || (i.hint && !e.name.toLowerCase().includes(i.hint.toLowerCase()) ? `${tt('vermutlich {0}', i.hint)}` : ''), e.old && tt('letzte bekannte Adresse'), e.t === 'dev' && (x.gone ? `${x.fix ? tt('feste IP, ') : ''}${tt('offline')}${e.c.last ? `${tt(', zuletzt vor {0}', fDur(since(e.c.last)))}` : ''}` : x.fix ? tt('feste IP') : tt('dynamisch'))].filter(Boolean).join(' · ');
        const inner = `<span class="n ${k}"><span>${pad(x.o)}</span></span><span class="m"><b>${esc(e.name)}</b><span class="cap">${esc(info)}</span>${old.length ? `<span class="cap" style="display:block">${x.dup ? tt('Doppelt vergeben, auch') : tt('auch eingetragen')}: ${esc(old.map((y) => y.name).join(', '))}</span>` : ''}</span>`;
        return `<div class="ipr ${x.gone ? 'gone' : ''}" data-k="i-${x.o}">${e.c ? `<button class="o" data-act="sheet" data-v="${esc(e.c.key)}">${inner}</button>` : `<button class="o" data-act="cell" data-v="${x.o}">${inner}</button>`}${can ? `<button class="pin" data-act="fixed" data-v="${esc(e.key)}" aria-pressed="${mk}" title="${mk ? tt('Markierung „Feste IP“ entfernen') : tt('Als feste IP markieren')}" aria-label="${tt('{0}: feste IP', esc(e.name))}">${icon('pin')}</button>` : ''}</div>`;
      };
      const block = (a, b) => {
        let out = '', run = 0, any = false; const flush = (end) => { if (run && !q && (F === 'all' || F === 'free')) { const n = end - run + 1; out += `<div class="free" data-k="f-${run}">${tt('{0} · {1} frei', n === 1 ? pad(run) : `${tt('{0} bis {1}', pad(run), pad(end))}`, nf(n))}</div>`; any = true; } run = 0; };
        for (let o = a; o <= b; o++) { const x = A[o - 1]; if (!x) { run ||= o; continue; } flush(o - 1); if (hit(x)) { out += row(x); any = true; } }
        flush(b); return any ? `<div class="devs" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${out}</div>` : '';
      };
      const part = (t, a, b, cl = '') => { if (a > b) return ''; const h = block(a, b), n = free.filter((o) => o >= a && o <= b).length; return h ? sec(t, cl ? `<div class="${cl}">${h}</div>` : h, `${tt('{0} von {1} frei', nf(n), nf(b - a + 1))}`) : ''; };
      const parts = isHome ? part(tk('Vor dem DHCP-Bereich'), 1, R.a - 1) + part({ k: 'DHCP-Bereich', t: tt('DHCP-Bereich {0} bis {1}', pad(R.a), pad(R.b)) }, R.a, R.b, 'rng') + part(tk('Nach dem DHCP-Bereich'), R.b + 1, 254) : part(tk('Alle Adressen'), 1, 254);
      const cnt = { all: used.length, fix: used.filter((x) => x.fix).length, dyn: used.filter((x) => !x.fix).length, gone: used.filter((x) => x.gone).length, free: free.length };
      const lg = (st, l) => `<span><i style="${st}"></i>${l}</span>`, mix = (v, p) => `background:color-mix(in srgb,var(${v}) ${p}%,var(--sf))`;
      return `${this.head(tt('IP-Adressen'), '', `${tt('Netz {0}.0', net)}`)}
      ${M.size > 1 ? `<div style="margin-bottom:20px">${this.chips('net', net, [...M].sort((a, b) => (b[0] === home) - (a[0] === home) || b[1].size - a[1].size).map(([k, v]) => [k, `${k}.x`, v.size]))}</div>` : ''}
      <div class="tiles">${tile(tt('Vergeben'), nf(used.length), `${tt('{0} online, {1} offline', nf(used.filter((x) => x.l.some((e) => e.online)).length), nf(cnt.gone))}`)}${isHome ? `${tile(tt('DHCP-Bereich'), `${tt('{0} bis {1}', pad(R.a), pad(R.b))}`, R.set ? `${tt('{0} Adressen', nf(size))}` : tt('Werkseinstellung angenommen'))}${tile(tt('Frei im DHCP-Bereich'), nf(fD.length), `${tt('{0} % belegt', nf(full))}`)}${tile(tt('Frei für feste IPs'), nf(fO.length), fO.length ? `${tt('nächste freie: {0}.{1}', net, fO[0])}` : tt('außerhalb des DHCP-Bereichs'))}` : tile(tt('Frei'), nf(free.length))}</div>
      ${lost.length ? `<div style="margin-top:14px">${this.fd([{ l: 'warn', t: `${tt('{0} ohne gemeldete IP', plural(lost.length, tt('Gerät'), tt('Geräte')))}`, d: `${tt('{0}{1}. {2} unten fälschlich als frei erscheinen. Tippe auf die passende Adresse und ordne das Gerät zu.', lost.slice(0, 4).map((e) => e.name).join(', '), lost.length > 4 ? ` ${tt('und {0} weitere', lost.length - 4)}` : '', lost.length === 1 ? tt('Die Adresse kann') : tt('Die Adressen können'))}` }])}</div>` : ''}
      ${dups.length ? `<div style="margin-top:14px">${this.fd(dups.map((x) => ({ l: 'crit', t: `${tt('{0}.{1} ist doppelt vergeben', net, x.o)}`, d: `${tt('{0} nutzen dieselbe Adresse. Gib einem der Geräte eine andere.', x.l.filter((e) => e.online).map((e) => e.name).join(tt(' und ')))}` })))}</div>` : ''}
      ${isHome && full >= 85 ? `<div style="margin-top:14px">${this.fd([{ l: 'warn', t: `${tt('Der DHCP-Bereich ist zu {0} % belegt', nf(full))}`, d: tt('Neue Geräte bekommen bald keine Adresse mehr. Vergrößere den Bereich oder räume alte Geräte auf.') }])}</div>` : ''}
      ${sec(tk('Belegungsplan'), `<div class="ipl">${isHome ? lg('background:color-mix(in srgb,var(--s2) 30%,transparent)', tt('DHCP-Bereich')) : ''}${lg(mix('--s1', 42), tt('dynamisch'))}${lg(mix('--s3', 48), tt('fest'))}${lg('box-shadow:inset 0 0 0 2px var(--s1)', tt('offline'))}${lg('background:var(--tx)', 'FRITZ!Box')}${lg('background:var(--fill2)', tt('frei'))}</div>
      <div class="ipm">${Array.from({ length: 256 }, (_, o) => cell(o)).join('')}</div>
      <div class="btns" style="margin-top:18px"><button class="btn" data-act="m" data-v="bulk">${icon('pin')}${tt('Feste IPs eintragen')}</button><button class="btn" data-act="m" data-v="dhcp">${icon('sliders')}${tt('DHCP-Bereich ändern')}</button></div>
      <div class="cap" style="margin-top:14px">${tt('Tippe auf eine Adresse, um das Gerät zu sehen oder sie als vergeben einzutragen.')}</div>`)}
      ${sec(tk('Belegung im Einzelnen'), `${this.chips('f', F, [['all', tt('Alle'), cnt.all], ['fix', tt('Fest'), cnt.fix], ['dyn', tt('Dynamisch'), cnt.dyn], ['gone', tt('Offline'), cnt.gone], ['free', tt('Frei'), cnt.free]])}<input type="search" placeholder="${tt('Name, IP, MAC oder Hersteller')}" aria-label="${tt('IP-Adressen durchsuchen')}">`)}
      ${isShut('Belegung im Einzelnen') ? '' : parts || `<div class="empty">${tt('Keine Adresse passt zu dieser Auswahl.')}</div>`}${this.failNote()}
      ${this.note(`${isHome && !R.set ? tt('<b>DHCP-Bereich prüfen:</b> Home Assistant bekommt ihn von der FRITZ!Box nicht mitgeteilt. Angenommen ist die Werkseinstellung. Mit „DHCP-Bereich ändern“ trägst du deinen ein.<br><br>') : ''}${tt('<b>Feste IPs:</b> Adressen außerhalb des DHCP-Bereichs gelten automatisch als fest. Hast du einem Gerät in der FRITZ!Box dauerhaft eine Adresse innerhalb des Bereichs zugewiesen, markiere es mit der Nadel.<br><br><b>Frei</b> heißt: Home Assistant kennt kein Gerät mit dieser Adresse. Offline-Geräte liefert die FRITZ!Box teils ohne IP. War ein Gerät einmal online, merkt sich die Karte seine Adresse. Alle anderen trägst du selbst ein.')}`)}`;
    }
    act(a, v, el) {
      const val = (n) => this.shadowRoot.querySelector(`[name=${n}]`)?.value.trim() || '', edit = (fn) => { this.fail = null; return editBook(this.hass, fn).then(() => { this.clear(); this.draw(); }, (e) => { this.fail = e?.message || String(e); this.draw(); }); };
      if (a === 'cell') { const { M, home } = this.nets(), l = M.get(M.has(this.ui.net) ? this.ui.net : home).get(Number(v)); this.fail = null; if (l?.length === 1 && l[0].c && !l[0].old) super.act('sheet', l[0].key, el); else { this.ui.cell = v; this.draw(); } }
      else if (a === 'sheet') { this.ui.cell = ''; super.act(a, v, el); }
      else if (a === 'm') { this.fail = null; this.ui.m = v; this.draw(); }
      else if (a === 'res') { const n = val('rn') || tt('Fest vergeben'); edit((b) => { b.res[v] = n; }); }
      else if (a === 'assign') { const { M, home, lost } = this.nets(), ip = `${M.has(this.ui.net) ? this.ui.net : home}.${this.ui.cell}`, e = lost.find((x) => x.mac === v); if (e) edit((b) => { b.dev[v] = { ip, ap: b.dev[v]?.ap || '' }; b.res[ip] = e.name; }); }
      else if (a === 'unres') { const { M } = this.nets(), m = /^(.*)\.(\d+)$/.exec(v), old = (M.get(m[1])?.get(+m[2]) || []).filter((e) => e.old).map((e) => e.mac); edit((b) => { delete b.res[v]; old.forEach((k) => delete b.dev[k]); }); }
      else if (a === 'dhcpsave') { const x = Number(val('da')), y = Number(val('db')); if (!(x >= 1 && x <= 254 && y >= 1 && y <= 254 && x < y)) { this.fail = tt('Bitte zwei Zahlen von 1 bis 254 eingeben, die erste kleiner als die zweite.'); this.draw(); } else edit((b) => { b.dhcp = { a: x, b: y }; }); }
      else if (a === 'bulksave') { const L = parseIps(val('bulk'), this.nets().home); if (!Object.keys(L).length) { this.fail = tt('Keine IP-Adresse gefunden.'); this.draw(); } else edit((b) => Object.assign(b.res, L)); }
      else { if (a === 'net') this.ui.cell = ''; super.act(a, v, el); }
    }
  }

  DICT = new Map(MSG.map(([k, ...v]) => [k, v]));
  {
    let l; try { l = JSON.parse(localStorage.getItem('selectedLanguage')); } catch (e) { /* nicht gesetzt */ }
    const h = document.querySelector('home-assistant')?.hass; if (h) hassLang(h); else setLang(l || navigator.language);
  }
  window.customCards = window.customCards || [];
  for (const [type, cls, name, description] of [
    ['fritz-overview-card', Overview, tt('FB Überblick'), tt('Zustand des ganzen Netzes auf einen Blick')],
    ['fritz-internet-card', Internet, tt('FB Internet'), tt('Status, Durchsatz, IP-Adressen und Neuverbindung')],
    ['fritz-traffic-card', Traffic, tt('FB Datenverkehr'), tt('Verlauf, Tagesvolumen und Hochrechnung')],
    ['fritz-line-card', Line, tt('FB Leitung'), tt('Tarifabgleich, Leitungsqualität und Neuverbindungen')],
    ['fritz-connections-card', Connections, tt('FB Verbindungen'), tt('Verbindungsbaum nach Zugangspunkt oder Netzwerk')],
    ['fritz-analysis-card', Analysis, tt('FB Analyse'), tt('Findet schlechte Verbindungen und nennt Ursachen')],
    ['fritz-activity-card', Activity, tt('FB Aktivität'), tt('Online-Verlauf, neue Geräte und Ereignisse')],
    ['fritz-devices-card', Devices, tt('FB Geräteverwaltung'), tt('Hersteller, unbekannte Geräte und Aufräumen')],
    ['fritz-ip-card', Ips, tt('FB IP-Adressen'), tt('Feste und freie Adressen, DHCP-Bereich')],
    ['fritz-control-card', Control, tt('FB Steuerung'), tt('WLAN, Internetzugang, Portfreigaben, Rufumleitungen')],
    ['fritz-system-card', System, tt('FB Box und Repeater'), tt('Firmware, Temperatur und Neustart')],
  ]) {
    if (!customElements.get(type)) customElements.define(type, cls);
    if (!window.customCards.some((c) => c.type === type)) window.customCards.push({ type, name, description, preview: true, documentationURL: 'https://github.com/M-Rapske/fb-cards' });
  }
  console.info(`%c FB Cards %c ${VERSION} `, 'background:#257de0;color:#fff;border-radius:3px 0 0 3px', 'background:#444;color:#fff;border-radius:0 3px 3px 0');
})();
