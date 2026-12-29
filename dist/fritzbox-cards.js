/**
 * FRITZ!Box Karten für Home Assistant – v2.4.0
 * Elf Lovelace-Karten für die Integration "FRITZ!Box Tools" (Domain: fritz).
 * https://github.com/M-Rapske/fritzbox-cards – MIT-Lizenz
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
  const VERSION = '2.4.0';
  const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

  /* ───────────── Hilfen ───────────── */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const bad = (s) => s == null || s === '' || s === 'unavailable' || s === 'unknown';
  const num = (st) => { if (!st || bad(st.state)) return null; const n = Number(st.state); return Number.isFinite(n) ? n : null; };
  const nf = (n, d = 0) => n == null ? '–' : n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
  const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

  // Umrechnung nach Mbit/s bzw. GB – Einheiten lassen sich in HA pro Entität ändern
  const RATE = { 'bit/s': 1e-6, 'kbit/s': 1e-3, 'Mbit/s': 1, 'Gbit/s': 1e3, 'B/s': 8e-6, 'kB/s': 8e-3, 'KB/s': 8e-3, 'MB/s': 8, 'GB/s': 8e3, 'KiB/s': 8.192e-3, 'MiB/s': 8.388608, 'GiB/s': 8589.934592 };
  const SIZE = { B: 1e-9, kB: 1e-6, KB: 1e-6, MB: 1e-3, GB: 1, TB: 1e3, KiB: 1.024e-6, MiB: 1.048576e-3, GiB: 1.073741824, TiB: 1099.511627776 };
  const rateFactor = (st) => RATE[st?.attributes?.unit_of_measurement] ?? 1;
  const sizeFactor = (st) => SIZE[st?.attributes?.unit_of_measurement] ?? 1;
  const mbit = (st) => { const n = num(st); return n == null ? null : n * rateFactor(st); };
  const gbyte = (st) => { const n = num(st); return n == null ? null : n * sizeFactor(st); };

  const rateParts = (m) => m == null ? ['–', ''] : m >= 1000 ? [nf(m / 1000, 2), 'Gbit/s'] : [nf(m, m < 100 ? 1 : 0), 'Mbit/s'];
  const fRate = (m) => rateParts(m).join(' ').trim();
  const fSize = (g) => g == null ? '–' : g >= 1000 ? `${nf(g / 1000, 2)} TB` : `${nf(g, g < 100 ? 1 : 0)} GB`;
  const fDur = (ms) => {
    if (ms == null || !Number.isFinite(ms)) return '–';
    const m = Math.round(Math.max(0, ms) / MIN);
    if (m < 1) return 'unter 1 Min.';
    if (m < 60) return `${m} Min.`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} Std. ${m % 60} Min.`;
    const d = Math.floor(h / 24);
    return `${d} ${d === 1 ? 'Tag' : 'Tage'} ${h % 24} Std.`;
  };
  const fTime = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const fDate = (t) => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const since = (iso) => { const t = Date.parse(iso); return Number.isFinite(t) ? Date.now() - t : null; };

  /* ───────────── Icons (eigene, 24er Raster) ───────────── */
  const I = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    down: '<path d="M12 4v15M6 13l6 6 6-6"/>', up: '<path d="M12 20V5M6 11l6-6 6 6"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
    warn: '<path d="M12 4L2.8 20h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
    bad: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
    wifi: '<path d="M2.5 9.5a14 14 0 0119 0M5.8 13a9 9 0 0112.4 0M9 16.4a4.4 4.4 0 016 0"/><path d="M12 19.8v.1"/>',
    lan: '<rect x="9" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 8v4M6 16v-4h12v4"/>',
    box: '<rect x="3" y="12" width="18" height="7" rx="2"/><path d="M7 15.5v.1M10.5 15.5v.1M7 12L5 5M17 12l2-7"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7.5 15l3.5-5 3 3 5-7"/>',
    line: '<path d="M2.5 12h4l2.5-7 5 14 2.5-7h5"/>',
    scan: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    refresh: '<path d="M20 5v5h-5M4 19v-5h5"/><path d="M5.5 9.5A7.5 7.5 0 0119 8l1 2M18.500 14.500A7.500 7.500 0 015 16l-1-2"/>',
    power: '<path d="M12 3v8"/><path d="M6.500 6.500a8 8 0 1011 0"/>',
    chev: '<path d="M7 10l5 5 5-5"/>', out: '<path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-9 9"/>',
    port: '<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>',
    phone: '<path d="M6 3h3l2 5-2.500 1.500a11 11 0 006 6L16 13l5 2v3c0 2-1.500 3-3 3C10 21 3 14 3 6c0-1.500 1-3 3-3z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3.500-7 8-7s8 2 8 7"/>',
    tick: '<path d="M5 12.5l4.500 4.500L19 7.500"/>',
    pin: '<path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8"/>',
    phone2: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>', tablet: '<rect x="4.500" y="3" width="15" height="18" rx="2.500"/><path d="M11 18h2"/>',
    laptop: '<rect x="4.500" y="5" width="15" height="10.500" rx="1.500"/><path d="M2.500 19h19"/>', tv: '<rect x="2.500" y="4.500" width="19" height="12.500" rx="2"/><path d="M8 20.500h8"/>',
    printer: '<path d="M7 8V3.500h10V8M7 17H4V9.500A1.500 1.500 0 015.500 8h13A1.500 1.500 0 0120 9.500V17h-3"/><path d="M7 14h10v6.500H7z"/>', cam: '<rect x="2.500" y="6.500" width="13" height="11" rx="2"/><path d="M15.500 11l6-3v8l-6-3"/>',
    speaker: '<rect x="6" y="2.500" width="12" height="19" rx="2.500"/><circle cx="12" cy="14.500" r="3.500"/><path d="M12 6.800v.1"/>', server: '<rect x="3.500" y="4" width="17" height="7" rx="2"/><rect x="3.500" y="13" width="17" height="7" rx="2"/><path d="M7.500 7.500v.1M7.500 16.500v.1"/>',
    game: '<rect x="2.500" y="7" width="19" height="10.500" rx="5"/><path d="M8 10.200v4M6 12.200h4M15.500 11.200v.1M17.500 13.400v.1"/>', robot: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9.500" r="2.500"/><path d="M5 16h14"/>',
    thermo: '<path d="M10 14V5.500a2 2 0 014 0V14a4 4 0 11-4 0z"/><path d="M12 10v7"/>', bulb: '<path d="M9 17c0-2.500-3-3.500-3-7.500a6 6 0 0112 0c0 4-3 5-3 7.500zM10 20.500h4"/>', plug: '<path d="M8.500 3v5M15.500 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4"/>',
    help: '<path d="M8.500 9a3.600 3.600 0 117 1c0 2.500-3.500 2.700-3.500 5M12 18.800v.1"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    eye: '<path d="M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7z"/><circle cx="12" cy="12" r="3"/>',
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

  const UNKNOWN_AP = 'Zugangspunkt unbekannt';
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
    return out.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
  }

  /* ───────────── Bewertung ───────────── */
  const sigLevel = (s, cfg = {}) => {
    const weak = cfg.signal_weak ?? -75, ok = cfg.signal_ok ?? -67;
    if (s == null) return null;
    if (s >= ok + 10) return { n: 4, c: 'good', t: 'sehr gut' };
    if (s >= ok) return { n: 3, c: 'good', t: 'gut' };
    if (s >= weak) return { n: 2, c: 'warn', t: 'mittel' };
    return { n: 1, c: 'crit', t: 'schwach' };
  };
  const bars = (s, cfg) => {
    const l = sigLevel(s, cfg); if (!l) return '';
    return `<svg class="bars ${l.c}" viewBox="0 0 18 14" role="img" aria-label="Signal ${l.t}">${[0, 1, 2, 3].map((i) => `<rect class="${i < l.n ? 'on' : ''}" x="${i * 4.700}" y="${10 - i * 3.200}" width="3.200" height="${4 + i * 3.200}" rx="1"/>`).join('')}</svg>`;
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
    return ids.length ? hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(start).toISOString(), statistic_ids: ids, period, types }) : Promise.resolve({});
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
    const ticks = Array.from({ length: n }, (_, i) => { const t = t0 + (t1 - t0) * i / (n - 1); return `<text class="ax" x="${x(t)}" y="${h - 4}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${long ? new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : fTime(t)}</text>`; }).join('');
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Verlauf ${series.map((s) => s.name).join(' und ')} in Mbit/s">${grid}${ticks}${series.map((s) => `<path class="ar ${s.c}" d="${areaOf(s.pts, x, y, h - B)}"/><path class="ln ${s.c}" d="${pathOf(s.pts, x, y)}"/>`).join('')}</svg>`;
  }
  const areaOf = (pts, x, y, base) => { let d = '', run = []; const end = () => { if (run.length > 1) d += `${pathOf(run, x, y)}L${x(run[run.length - 1][0]).toFixed(1)} ${base}L${x(run[0][0]).toFixed(1)} ${base}Z`; run = []; }; for (const p of pts) p[1] == null ? end() : run.push(p); end(); return d; };
  function spark(pts, c, w = 120, h = 30, lo, hi) {
    const v = pts.map((p) => p[1]).filter((q) => q != null); if (v.length < 2) return '';
    const a = lo ?? 0, b = Math.max(hi ?? Math.max(...v), a + 0.1), t0 = pts[0][0], t1 = pts[pts.length - 1][0], X = (t) => (t - t0) / (t1 - t0) * w, Y = (q) => h - 2 - (Math.min(b, Math.max(a, q)) - a) / (b - a) * (h - 4);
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

  function assess(c, h, days, cfg) {
    const why = [], tips = [], weak = cfg.signal_weak ?? -75, ok = cfg.signal_ok ?? -67; let pen = 0;
    const sig = h.sig ?? c.signal, n = h.drops.length, perDay = n / days;
    if (c.kind !== 'lan' && sig != null) {
      if (sig < weak) { pen += sig < weak - 7 ? 60 : 46; why.push('Schwaches Signal'); }
      else if (sig < ok) { pen += 22; why.push('Mittleres Signal'); }
      if (h.min != null && h.max != null && h.max - h.min > 20 && sig < ok) { pen += 8; why.push('Signal schwankt'); }
    }
    if (n) { pen += n === 1 ? 5 : Math.min(55, 4 + perDay * 8); why.push(plural(n, 'Aussetzer', 'Aussetzer')); }
    if (c.kind === 'wlan' && c.down != null && c.maxDown > 50 && c.down / c.maxDown < 0.15) { pen += 10; why.push('Niedrige Linkrate'); }
    if (sig != null && sig < ok && c.kind !== 'lan') tips.push('Bring das Gerät näher an einen Zugangspunkt oder stell einen Repeater auf halber Strecke auf.', 'Prüfe, ob es am nächstgelegenen Zugangspunkt hängt. WLAN am Gerät aus- und wieder einschalten erzwingt eine neue Wahl.');
    if (sig != null && sig < ok && (c.band === '5 GHz' || c.band === '6 GHz')) tips.push(`Das Gerät funkt gerade mit ${c.band}. Auf 2,4 GHz reicht das Signal weiter und kommt besser durch Wände.`);
    if (n > 1) {
      if (c.kind === 'lan') tips.push('Tausche Netzwerkkabel und Port.', 'Stell den LAN-Port der FRITZ!Box von „Green Mode“ auf „Power Mode“.', 'Prüfe den Energiesparmodus der Netzwerkkarte.');
      else if (sig == null || sig >= ok) tips.push('Häufige Ursachen sind Energiesparmodus, ein schwaches Netzteil oder alte Firmware des Geräts.', 'Den Abmeldegrund zeigt die FRITZ!Box unter System → Ereignisse → WLAN.');
      else tips.push('Prüfe in der FRITZ!Box unter WLAN → Funkkanal die Belegung und lass den Kanal automatisch setzen.');
    }
    if (c.kind === 'lan' && c.maxDown != null && c.maxDown <= 100) tips.push('Die LAN-Verbindung läuft mit höchstens 100 Mbit/s. Kann das Gerät mehr, liegt es oft am Kabel oder am Port.');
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
  const HINTS = [[/iphone/i, 'iPhone'], [/ipad/i, 'iPad'], [/macbook|imac|mac-?mini/i, 'Mac'], [/apple.?tv/i, 'Apple TV'], [/bambu/i, '3D-Drucker'], [/shelly|allterco/i, 'Shelly-Schaltgerät'], [/tasmota|esphome|^esp[-_]/i, 'Smart-Home-Gerät'], [/tuya/i, 'Smart-Home-Gerät (Tuya)'],
    [/fire.?tv|kindle|echo|amazon/i, 'Amazon-Gerät, etwa Echo oder Fire TV'], [/chromecast|google.?(home|nest)|nest/i, 'Google-Lautsprecher oder Chromecast'], [/sonos/i, 'Sonos-Lautsprecher'], [/playstation|nintendo|xbox/i, 'Spielkonsole'], [/synology|diskstation|qnap/i, 'NAS'], [/raspberry/i, 'Raspberry Pi'],
    [/brother|canon|epson|kyocera|printer|drucker/i, 'Drucker'], [/bravia|webos|lgwebostv|samsung.?tv|smart.?tv/i, 'Fernseher'], [/roborock|dreame|roomba|irobot|ecovacs/i, 'Saugroboter'], [/hikvision|dahua|reolink|camera|kamera/i, 'Kamera'], [/vmware|qemu|virtualbox|proxmox/i, 'Virtuelle Maschine'], [/^(desktop|laptop)-/i, 'Windows-PC'], [/android|galaxy|pixel|redmi|oneplus/i, 'Android-Gerät'], [/espressif/i, 'Smart-Home-Gerät (ESP-Chip)'], [/signify|philips light/i, 'Hue-Beleuchtung']];
  const GENERIC = [/^pc[-_.]?([0-9a-f]{1,3}[-_.:]){2,}/i, /^([0-9a-f]{2}[-_.:]?){5}[0-9a-f]{2}$/i, /^\d+([-.]\d+){3}$/, /^(android|esp|espressif|device|wlan|host)[-_]?[0-9a-f]{4,}$/i, /^(unknown|unbekannt|localhost|espressif|android|wlan0|null|none|\*|-)?$/i];
  let knownLabel = 'bekannt', fixedLabel = 'feste_ip';
  const FIXED = 'Feste IP';
  const isFixed = (hass, key) => (hass.devices?.[key]?.labels || []).includes(fixedLabel);
  const KNOWN = 'Bekannt', TRACKED = 'FRITZ!Box Tracked device';
  function identity(hass, c) {
    const dev = hass.devices?.[c.key], m = hex(c.mac), random = isRandom(c.mac), vendor = oui.map[m.slice(0, 6)] || '';
    // Kennt eine andere Integration dieselbe MAC-Adresse, ist ihr Eintrag genauer
    const sib = !m ? [] : macIndex(hass).get(m) || [], other = sib.find((d) => d.id !== c.key && d.model !== TRACKED && !(d.identifiers || []).some(([x]) => x === 'fritz')) || (dev && dev.model !== TRACKED && (dev.identifiers || []).length ? dev : null);
    const maker = other?.manufacturer && !/^FRITZ!$/.test(other.manufacturer) ? other.manufacturer : vendor;
    const hint = other?.model || c.model || HINTS.find(([re]) => re.test(c.name) || re.test(c.host) || re.test(maker))?.[1] || (random ? 'Smartphone, Tablet oder Notebook' : '');
    const generic = GENERIC.some((re) => re.test(c.name.trim())), marked = (dev?.labels || []).some((l) => l === knownLabel), known = !!(marked || dev?.name_by_user || dev?.area_id || other);
    const born = (dev?.created_at || 0) * 1000;
    return { maker, vendor, random, hint, sure: !!(other?.model || c.model), generic, marked, known, unclear: !known && (generic || (random && !hint.length) || (born > Date.now() - 7 * DAY && born > 1e12)), born: born > 1e12 ? born : null, other };
  }
  const GLYPH = [['tablet', /ipad|tablet|kindle|galaxy.?tab/i], ['cam', /kamera|camera|cam\b|webcam|reolink|hikvision|dahua|klingel|doorbell/i], ['speaker', /lautsprecher|speaker|sonos|echo|homepod|google.?home|nest|radio|receiver|soundbar/i], ['tv', /fernseh|tv\b|bravia|webos|chromecast|fire.?tv/i], ['game', /konsole|playstation|\bps[45]\b|xbox|nintendo|switch.?(oled|lite)/i],
    ['printer', /drucker|printer|brother|canon|epson|kyocera|officejet|laserjet/i], ['server', /\bnas\b|server|synology|diskstation|qnap|raspberry|home.?assistant|proxmox|virtuell/i], ['robot', /saug|wisch|robo(t|rock)|roomba|dreame|mäher/i], ['laptop', /notebook|laptop|macbook|desktop|windows|\bpc\b|^pc[-_\d]|imac|\bmac\b/i], ['phone2', /phone|handy|smartphone|android|pixel|galaxy|redmi|oneplus/i],
    ['thermo', /thermostat|heiz|klima|temperatur|wärme/i], ['bulb', /lampe|licht|light|hue|leuchte|wled/i], ['plug', /steckdose|plug|shelly|tasmota|esp|smart-home|tuya|wallbox|wasch|trockner|spülmaschine|kühl|zähler|solar|wechselrichter/i]];
  const glyph = (c, i) => (!i?.generic && GLYPH.find(([, re]) => re.test(c.name))?.[0]) || GLYPH.find(([, re]) => re.test(`${i?.hint || ''} ${i?.maker || ''}`))?.[0] || (c.kind === 'lan' ? 'lan' : 'wifi');
  let macC = {};
  const macIndex = (hass) => {
    if (macC.d === hass.devices) return macC.m;
    const m = new Map(); for (const d of Object.values(hass.devices || {})) for (const [t, v] of d.connections || []) if (t === 'mac') { const k = hex(v); m.set(k, [...(m.get(k) || []), d]); }
    macC = { d: hass.devices, m }; return m;
  };
  const idText = (i, name = '') => [i.maker || (i.random ? 'Zufällige MAC-Adresse' : 'Hersteller unbekannt'), i.hint && !`${i.maker} ${name}`.toLowerCase().includes(i.hint.toLowerCase()) ? (i.sure ? i.hint : `vermutlich ${i.hint}`) : ''].filter(Boolean).join(' · ');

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
  const BAND = { '2G': '2,4 GHz', '5G': '5 GHz', '6G': '6 GHz' };
  function parseMesh(topo, hosts) {
    const I = new Map(), nodes = new Map(), dev = {}, H = {};
    for (const n of topo?.nodes || []) { nodes.set(n.uid, n); for (const f of n.node_interfaces || []) I.set(f.uid, { f, n }); }
    const info = (f) => { const [t, b] = String(f?.name || '').split(':'); return { lan: f?.type === 'LAN', port: f?.type === 'LAN' && /^LAN$/i.test(t) && b ? b : '', band: BAND[b] || '', chan: f?.current_channel || null, guest: /GUEST/i.test(f?.opmode || f?.op_mode || '') }; };
    const up = {}, chans = {};
    for (const n of nodes.values()) for (const f of n.node_interfaces || []) {
      const i = info(f); if (n.is_meshed && /^AP:/.test(f.name || '') && i.band && i.chan) ((chans[n.device_name] ??= {})[i.band] = i.chan);
      for (const l of f.node_links || []) {
        if (l.state !== 'CONNECTED') continue;
        const a = I.get(l.node_interface_1_uid), b = I.get(l.node_interface_2_uid); if (!a || !b) continue;
        if (a.n.is_meshed && b.n.is_meshed) {
          // Richtung: der Repeater hängt am Master bzw. mit seiner UPLINK-Schnittstelle am anderen Gerät
          const kid = b.n.mesh_role === 'slave' && (a.n.mesh_role === 'master' || /^UPLINK/.test(b.f.name || '')) ? b : a.n.mesh_role === 'slave' ? a : b, par = kid === b ? a : b, x = info(par.f), y = info(kid.f), mb = Math.max(l.cur_data_rate_tx || 0, l.cur_data_rate_rx || 0) / 1000, top = Math.max(l.max_data_rate_tx || 0, l.max_data_rate_rx || 0) / 1000;
          up[kid.n.device_name] = { to: par.n.device_name, lan: l.type === 'LAN', band: x.band || y.band, rate: mb || top || null, sig: l.type === 'WLAN' && l.rx_rcpi < 0 ? l.rx_rcpi : null };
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

  const rateNoise = (v) => v < 4 ? ['crit', 'kritisch'] : v < 6 ? ['warn', 'knapp'] : ['good', v >= 9 ? 'gut' : 'normal'];
  const rateAtt = (v) => v > 40 ? ['crit', 'hoch'] : v > 25 ? ['warn', 'erhöht'] : ['good', 'gut'];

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
.unit+.unit{margin-top:36px}.unit .t{display:flex;align-items:center;gap:16px;margin-bottom:18px}.unit .t>.i{width:34px;height:34px;color:var(--ac);stroke-width:1.5}.unit .t b{font-size:18px;font-weight:620}.unit .btns{margin-top:16px}
dialog{border:0;padding:30px;width:min(560px,calc(100vw - 32px));max-height:min(86vh,900px);border-radius:30px;background:var(--card-background-color,var(--sf));box-shadow:0 30px 90px rgba(0,0,0,.4);overflow:auto;overscroll-behavior:contain}dialog::backdrop{background:rgba(0,0,0,.5);backdrop-filter:blur(5px)}
dialog[open]{animation:in .32s var(--ease)}@keyframes in{from{opacity:0;transform:translateY(26px)}}dialog .hd{flex-wrap:nowrap;align-items:flex-start;position:sticky;top:-30px;z-index:2;background:inherit;margin:-30px -30px 0;padding:30px 30px 20px}dialog .hd>div{min-width:0;overflow-wrap:anywhere}.x{width:44px;height:44px;border-radius:50%;background:var(--fill);display:flex;align-items:center;justify-content:center;flex:none}
.visit{padding:16px 18px;border-radius:20px;background:var(--fill)}.visit+.visit{margin-top:10px}.visit .h{display:flex;gap:12px;align-items:baseline}.visit .h b{font-weight:600}.visit .h .cap{margin-left:auto;white-space:nowrap}.visit .s{display:flex;gap:10px;font-size:14px;margin-top:7px;align-items:baseline}.visit .s i{width:8px;height:8px;border-radius:50%;background:var(--s3);flex:none;align-self:center}.visit .s .cap{margin-left:auto;white-space:nowrap}
.edit{display:flex;gap:10px;flex-wrap:wrap}.edit textarea{font:inherit;font-size:16px;color:inherit;background:var(--fill);border:0;border-radius:20px;padding:14px 18px;min-height:190px;width:100%;resize:vertical}.edit label{flex:1 1 110px;font-size:13.5px;color:var(--mu)}.edit label input{width:100%;margin-top:6px;color:var(--tx)}.edit input{font:inherit;font-size:16px;color:inherit;background:var(--fill);border:0;border-radius:99px;padding:11px 20px;min-height:48px;flex:1 1 180px;min-width:0}.btn.pri{background:var(--tx);color:var(--sf)}.btn:disabled{opacity:.4;cursor:default}
.chk{width:26px;height:26px;border-radius:9px;border:2px solid var(--mu);flex:none;display:flex;align-items:center;justify-content:center;color:transparent}.chk .i{width:18px;height:18px;stroke-width:3}.dev[aria-checked=true] .chk{background:var(--ac);border-color:var(--ac);color:#fff}.dev[aria-checked=true]{background:color-mix(in srgb,var(--ac) 14%,transparent)}
.dev .m .cap.wr{white-space:normal}.tagq{width:44px;height:44px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--warn) 22%,transparent)}.tagq.k{background:var(--fill2)}
ul{margin:0;padding-left:20px}li{margin:8px 0}
@container (min-width:700px){.ipm{grid-template-columns:repeat(20,1fr)}.ipc{height:42px}.free{grid-column:auto;border:2px dashed var(--hl);border-radius:20px;min-height:68px;padding:7px 18px}.free::after{display:none}.rng .free{border-color:color-mix(in srgb,var(--s2) 45%,transparent)}}
@container (max-width:520px){ha-card{padding:22px 20px}.chips{margin:0 -20px;padding:3px 20px}.big{font-size:34px}.big small{display:block;margin:2px 0 0;font-size:14px}.flows{gap:20px}.hero{grid-template-columns:1fr;gap:26px}.hero>svg{max-width:210px;margin:0 auto}.hero h2{font-size:28px}.hd .seg{width:100%}.hd .seg button{flex:1;text-align:center;padding:7px 4px}.tgs{gap:10px}.tgs>*{flex-basis:calc(50% - 5px)}.tgs.w>*{flex-basis:100%}.rng{margin:0 -10px;padding:16px 10px}.legend{justify-content:space-between;gap:14px}.tiles{gap:10px}.tiles>*{flex-basis:calc(50% - 5px)}.tile{padding:15px 16px}}
@media (max-width:600px){dialog{width:100vw;max-width:100vw;margin:auto 0 0;border-radius:30px 30px 0 0;padding:26px 22px calc(26px + env(safe-area-inset-bottom))}dialog .hd{top:-26px;margin:-26px -22px 0;padding:26px 22px 18px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;

  /* ───────────── Basisklasse ───────────── */
  const FORM_LABEL = { title: 'Titel', box: 'FRITZ!Box (leer = automatisch)', hide_ip: 'Öffentliche IP-Adresse verbergen', hours: 'Zeitraum beim Öffnen', group_by: 'Gruppieren nach', signal_ok: 'Signal gut ab (dBm)', signal_weak: 'Signal schwach unter (dBm)', short_drop: 'Als Aussetzer zählen: offline kürzer als (Min.)', sections: 'Bereiche', ignore: 'Diese Geräte nicht auswerten', tariff_down: 'Gebuchter Download', tariff_up: 'Gebuchter Upload', vendor_lookup: 'Herstellerliste aus dem Internet laden', dhcp_start: 'DHCP-Bereich ab (letzte Zahl der IP)', dhcp_end: 'DHCP-Bereich bis (letzte Zahl der IP)', reserved: 'Weitere reservierte Adressen (IP: Name)' };
  const num_ = (min, max, u) => ({ number: { min, max, mode: 'box', unit_of_measurement: u } });
  const opts = (o, multiple = false) => ({ select: { multiple, mode: 'dropdown', options: Object.entries(o).map(([value, label]) => ({ value, label })) } });
  const THRESH = [{ name: 'signal_ok', selector: num_(-90, -40, 'dBm') }, { name: 'signal_weak', selector: num_(-95, -50, 'dBm') }];
  const JUDGE = [...THRESH, { name: 'short_drop', selector: num_(5, 240, 'Min.') }, { name: 'ignore', selector: { entity: { multiple: true, filter: { integration: 'fritz', domain: 'device_tracker' } } } }];
  const tile = (l, v, sub = '', c = '') => v == null || v === '' ? '' : `<div class="tile ${c}"><span class="cap">${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const sec = (t, body, right = '') => body ? `<div class="sec"><h3>${t}${right ? `<span class="cap">${right}</span>` : ''}</h3>${body}</div>` : '';
  const kindT = (c) => c.kind === 'wlan' ? 'WLAN' : c.kind === 'lan' ? 'LAN' : '';

  class Card extends HTMLElement {
    static form = [];
    static getConfigForm() {
      return {
        schema: [{ name: 'title', selector: { text: {} } }, { name: 'box', selector: { device: { filter: { integration: 'fritz' }, entity: { domain: 'button', device_class: 'restart' } } } }, ...this.form, ...(this.prototype.vendors ? [{ name: 'vendor_lookup', default: true, selector: { boolean: {} } }] : [])],
        computeLabel: (s) => FORM_LABEL[s.name],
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
    setConfig(c) { this.cfg = { ...c }; this.init?.(); this.data = null; this.err = null; this.loaded = 0; this.busy = false; this.tok = null; this.sig = null; if (this._hass) this.hass = this._hass; }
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
      if (!this.load || !this.isConnected || !this.box || !this._hass) return;
      if (!force && (this.busy || Date.now() - (this.loaded || 0) < this.every())) return;
      const tok = this.tok = Symbol(); this.busy = true; this.loaded = Date.now();
      this.load().then((d) => { if (tok === this.tok) { this.data = d; this.err = null; } })
        .catch((e) => { if (tok === this.tok) { this.err = e?.message || String(e); this.loaded = Date.now() - this.every() + MIN; } })
        .finally(() => { if (tok === this.tok) { this.busy = false; this.draw(); } });
    }
    head(title, right = '', sub = '') { return `<div class="hd"><div><h2>${esc(this.cfg.title || title)}</h2>${sub ? `<div class="cap">${sub}</div>` : ''}</div><span class="sp"></span>${right}</div>`; }
    note(t) { return `<div class="note">${t}</div>`; }
    wait(t = 'Verlauf wird geladen …') { return this.err ? this.note(`Verlauf konnte nicht geladen werden: ${esc(this.err)}`) : `<div class="empty">${t}</div>`; }
    failNote() { return this.fail ? this.note(`Das hat nicht geklappt: ${esc(this.fail)}`) : ''; }
    seg(act, cur, o) { return `<div class="seg" role="group">${Object.entries(o).map(([v, l]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(cur) === v}">${l}</button>`).join('')}</div>`; }
    chips(act, cur, list) { return `<div class="chips" role="group">${list.map(([v, l, n]) => `<button class="chip" data-k="${act}-${esc(v)}" data-act="${act}" data-v="${esc(v)}" aria-pressed="${cur === v}">${esc(l)}${n != null ? `<span>${n}</span>` : ''}</button>`).join('')}</div>`; }
    armBtn(id, ic, label, ask) { return id ? `<button class="btn ${this.ui.arm === id ? 'arm' : ''}" data-k="${id}" data-act="press" data-v="${id}">${icon(ic)}${this.ui.arm === id ? ask : label}</button>` : ''; }
    draw() {
      if (!this._hass || !this.cfg) return;
      let html;
      if (!this.box) html = `${this.head('FRITZ!Box')}<div class="empty">Keine Entitäten der Integration „FRITZ!Box Tools“ gefunden.<br>Prüfe unter Einstellungen → Geräte &amp; Dienste, ob sie eingerichtet ist.</div>`;
      else { try { html = this.html(); } catch (e) { console.error('fritzbox-cards', e); html = `<div class="empty">Fehler beim Zeichnen: ${esc(e.message)}</div>`; } }
      this.put(this.root, html); this.after?.();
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
    act(a, v) {
      if (a === 'more') { this.dlg.close(); this.clear(); this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: v } })); }
      else if (a === 'close') this.clear();
      else if (a === 'press') { if (this.arm(v)) this.call('button', 'press', v); }
      else if (a === 'wol') { this.call('button', 'press', v); this.ui.sent = v; }
      else if (a === 'toggle') { const on = this.hass.states[v]?.state === 'on'; if (!on || this.arm(v)) this.call('switch', on ? 'turn_off' : 'turn_on', v); }
      else if (a === 'flip') this.ui[v] = !this.ui[v];
      else if (a === 'range') { this.ui.range = Number(v); this.data = null; this.draw(); this.maybeLoad(true); return; }
      else if (a === 'rename') { const n = this.shadowRoot.querySelector('input[name=nm]')?.value.trim(); this.ws({ type: 'config/device_registry/update', device_id: v, name_by_user: n || null }, 'name'); return; }
      else if (a === 'known') { this.mark(v, KNOWN, 'mdi:check-decagram', 'green', 'known'); return; }
      else if (a === 'fixed') { this.mark(v, FIXED, 'mdi:pin', 'teal', 'fixed'); return; }
      else if (a === 'wolon') {
        this.ws({ type: 'config/entity_registry/list' }).then((L) => { if (!L) return null; const e = L.find((x) => x.platform === 'fritz' && x.device_id === v && /_wake_on_lan$/.test(x.unique_id || '')); if (!e) { this.fail = 'Für dieses Gerät bietet die Integration kein Aufwecken an.'; this.draw(); return null; } return this.ws({ type: 'config/entity_registry/update', entity_id: e.entity_id, disabled_by: null }, 'wol'); }); return;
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
      let l = all.find((x) => x.name === name); if (!l) l = await this.ws({ type: 'config/label_registry/create', name, icon: ic, color }); if (!l) return;
      if (name === KNOWN) knownLabel = l.label_id; else fixedLabel = l.label_id;
      const cur = d.labels || [];
      await this.ws({ type: 'config/device_registry/update', device_id: key, labels: cur.includes(l.label_id) ? cur.filter((x) => x !== l.label_id) : [...cur, l.label_id] }, done);
    }
    loadVisits() {
      const k = this.ui.sheet, n = this.ui.days || 7, c = clientList(this.hass, this.m).find((x) => x.key === k); this.vis = null; if (!c) return;
      visits(this.hass, c, n).then((d) => ({ d }), (e) => ({ err: e?.message || String(e) })).then((x) => { if (this.ui.sheet === k && (this.ui.days || 7) === n) { this.vis = x; this.draw(); } });
    }
    visitList(c) {
      const x = this.vis, n = this.ui.days || 7, sg = this.seg('days', n, { 1: '24 Std.', 7: '7 Tage', 30: '30 Tage' });
      const day = (t) => { const a = new Date(t), d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / DAY); return d === 0 ? 'Heute' : d === 1 ? 'Gestern' : a.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }); };
      const span = (v) => `${v.a <= Date.now() - n * DAY + MIN ? 'Schon vor' : ''} ${day(v.a)} ${fTime(v.a)} ${v.open ? 'bis jetzt' : `bis ${day(v.b) === day(v.a) ? '' : day(v.b) + ' '}${fTime(v.b)}`}`.trim();
      let b;
      if (!x) b = '<div class="empty">Verlauf wird gelesen …</div>';
      else if (x.err) b = this.note(`Verlauf konnte nicht geladen werden: ${esc(x.err)}`);
      else {
        const d = x.d;
        b = `${d.V.length ? `<div class="tiles" style="margin-bottom:12px">${tile('Online insgesamt', fDur(d.total), plural(d.V.length + d.more, 'Verbindung', 'Verbindungen'))}${d.ap.length ? tile('Meist verbunden über', esc(d.ap[0][0]), d.ap.length > 1 ? `auch ${esc(d.ap.slice(1).map((q) => q[0]).join(', '))}` : '') : ''}</div>${d.V.slice(0, this.ui.allv ? 15 : 5).map((v) => `<div class="visit"><div class="h"><b>${esc(span(v))}</b><span class="cap">${fDur(v.b - v.a)}</span></div>${v.seg.slice().reverse().slice(0, this.ui.allv ? 40 : 6).map((s) => `<div class="s"><i></i><span>${esc(s.ap)}${s.ssid ? ` <span class="cap" style="margin:0">${esc(s.ssid)}</span>` : ''}</span>${v.seg.length > 1 ? `<span class="cap">ab ${new Date(v.a).toDateString() !== new Date(v.b).toDateString() ? `${day(s.a)} ` : ''}${fTime(s.a)}</span>` : ''}</div>`).join('') + (!this.ui.allv && v.seg.length > 6 ? `<div class="cap" style="margin-top:8px">und ${v.seg.length - 6} frühere Wechsel</div>` : '') || '<div class="cap" style="margin-top:6px">Zugangspunkt nicht aufgezeichnet</div>'}</div>`).join('')}` : `<div class="cap">${d.empty ? 'Für dieses Gerät ist nichts aufgezeichnet.' : 'In diesem Zeitraum war das Gerät nie online.'}</div>`}
          ${d.V.length > 5 || d.V.some((v) => v.seg.length > 6) ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="allv">${this.ui.allv ? 'Weniger anzeigen' : 'Mehr anzeigen'}</button></div>` : ''}${this.ui.allv && d.more ? `<div class="cap" style="margin-top:12px">Ältere Verbindungen: ${d.more}. Alle zeigt „Verlauf öffnen“.</div>` : ''}
          ${d.V.some((v) => v.seg.length > 1) ? '<div class="cap" style="margin-top:12px">Der Zugangspunkt wird stichprobenartig gelesen. Wechselzeiten sind ungefähr, sehr kurze Wechsel können fehlen.</div>' : ''}
          ${d.from ? `<div class="cap" style="margin-top:12px">Die Aufzeichnung beginnt am ${fDate(d.from)}. Home Assistant hebt den Verlauf normalerweise 10 Tage auf.</div>` : ''}`;
      }
      return `<div class="sec"><h3>Wann und wo verbunden</h3><div style="margin:-2px 0 14px">${sg}</div>${b}</div>`;
    }
    ident(c) {
      const i = this.who(c), can = this.admin && this.hass.devices?.[c.key];
      return `${sec('Was ist das?', `<div class="tiles">${tile('Hersteller', esc(i.maker || (i.random ? 'Nicht erkennbar' : oui.busy ? 'Wird geladen …' : 'Unbekannt')))}${i.hint ? tile(i.sure ? 'Modell' : 'Vermutlich', esc(i.hint)) : ''}${i.born ? tile('In Home Assistant seit', fDate(i.born)) : ''}</div>${i.random ? this.note('Das Gerät nutzt eine <b>zufällige MAC-Adresse</b>. Das machen vor allem Smartphones, Tablets und Notebooks. Ein Hersteller lässt sich daraus nicht ableiten, und nach einem Wechsel erscheint es als neues Gerät.') : ''}
        ${can ? `<div class="edit" style="margin-top:14px"><input name="nm" data-k="nm-${esc(c.key)}" value="${esc(c.name)}" aria-label="Name in Home Assistant" autocomplete="off"><button class="btn" data-act="rename" data-v="${esc(c.key)}">${this.ui.done === 'name' ? 'Gespeichert' : 'Umbenennen'}</button><button class="btn" data-act="known" data-v="${esc(c.key)}">${icon(i.marked ? 'ok' : 'user')}${i.marked ? 'Bekannt' : 'Als bekannt markieren'}</button></div>` : ''}`, i.known ? 'bekannt' : i.unclear ? 'noch nicht zugeordnet' : '')}`;
    }
    toggle(id, name, sub, ic, row = '') {
      const s = this.hass.states[id]?.state, armed = this.ui.arm === id;
      return `<button class="tg ${row} ${armed ? 'arm' : ''}" data-k="t-${id}" role="switch" aria-checked="${s === 'on'}" data-act="toggle" data-v="${id}" ${bad(s) ? 'disabled' : ''}>${icon(ic)}<span><b>${esc(name)}</b><span class="cap">${armed ? 'Zum Ausschalten nochmal tippen' : `${s === 'on' ? 'An' : s === 'off' ? 'Aus' : 'Nicht verfügbar'}${sub ? ` · ${esc(sub)}` : ''}`}</span></span></button>`;
    }
    dev(c, sub, right, left = '') { return `<button class="dev ${c.online ? '' : 'off'}" data-k="d-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}">${left}<span class="m"><b>${esc(c.name)}</b><span class="cap">${esc(sub)}</span></span>${right}</button>`; }
    // Detailfenster für ein Gerät, von mehreren Karten genutzt
    sheet(c) {
      const D = this.data?.D || this.sheetD, h = D?.dev[c.key], a = h && assess(c, h, D.hours / 24, this.cfg), lv = c.online ? sigLevel(c.signal, this.cfg) : null, W = h && D.t1 - D.t0;
      const sp = h ? spark(h.pts, 'k1', 300, 58, -95, -35) : '';
      return `<div class="hd"><div><h2>${esc(c.name)}</h2><div class="cap">${esc([c.online ? 'Online' : 'Offline', kindT(c), c.ap !== UNKNOWN_AP && c.ap].filter(Boolean).join(' · '))}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="Schließen">${icon('x')}</button></div>
      <div class="tiles">${lv ? tile('Signal', `${nf(c.signal)} dBm`, lv.t) : ''}${c.down != null || c.up != null ? tile('Linkrate', `↓ ${fRate(c.down)}`, `↑ ${fRate(c.up)}`) : c.maxDown != null ? tile('Linkrate maximal', fRate(c.maxDown)) : ''}${h ? tile('Heute online', fDur(h.today)) : ''}${c.band ? tile('Funkband', c.band, c.chan ? `Kanal ${c.chan}` : '') : c.port ? tile('LAN-Anschluss', `LAN ${esc(c.port)}`) : ''}${c.guest ? tile('Netz', 'Gastnetz') : c.vpn ? tile('Netz', 'VPN') : ''}${!c.online && c.last ? tile('Zuletzt gesehen', `vor ${fDur(since(c.last))}`) : ''}${a ? tile('Bewertung', `${a.score} von 100`, a.why.length ? '' : a.blind ? 'Signal nicht gemessen' : 'keine Auffälligkeiten') : ''}</div>
      ${this.ident(c)}${this.visitList(c)}
      ${h ? sec(D.hours <= 24 ? 'Letzte 24 Stunden' : `Letzte ${D.hours / 24} Tage`, `<div class="tl ${c.kind}">${h.rows.map((r, i) => r.s !== 'home' ? '' : `<i style="left:${((r.t - D.t0) / W * 100).toFixed(2)}%;width:${(((h.rows[i + 1]?.t ?? D.t1) - r.t) / W * 100).toFixed(2)}%"></i>`).join('')}</div><div class="hx"><span>${fDate(D.t0)}</span><span>jetzt</span></div>`, `${nf(h.share)} % der Zeit`) : ''}
      ${sp ? sec('Signalverlauf', `<div class="k1">${sp}</div>`, `${nf(h.min)} bis ${nf(h.max)} dBm`) : ''}
      ${h?.drops.length ? sec('Aussetzer', `<div class="feed">${h.drops.slice(-4).reverse().map((d) => `<div class="ev warn"><span>${fDate(d.t)}</span><span class="cap">${fDur(d.dur)}</span></div>`).join('')}</div>`, h.drops.length > 4 ? `${h.drops.length} insgesamt` : '') : ''}
      ${a?.tips.length ? sec('Was hilft', `<ul>${a.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`) : ''}
      ${sec('Netzwerk', `<div class="tiles">${tile('IP-Adresse', esc(c.ip), '', 'sm')}${tile('WLAN-Name', esc(c.ssid), '', 'sm')}${tile('MAC-Adresse', esc(c.mac), '', 'sm mac')}${tile('Hostname', esc(c.host), '', 'sm')}</div>${this.admin && c.ip && this.hass.devices?.[c.key] ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="fixed" data-v="${esc(c.key)}">${icon('pin')}${isFixed(this.hass, c.key) ? 'Feste IP, Markierung entfernen' : 'Als feste IP markieren'}</button></div>` : ''}`)}
      ${c.r.internet_access ? `<div class="sec">${this.toggle(c.r.internet_access, 'Internetzugang', '', 'globe', 'rw')}</div>` : ''}
      <div class="btns"><button class="btn" data-act="more" data-v="${c.r.signal_strength || c.tracker}">${icon('chart')}Verlauf öffnen</button>${c.r.wake_on_lan ? `<button class="btn" data-act="wol" data-v="${c.r.wake_on_lan}">${icon('power')}${this.ui.sent === c.r.wake_on_lan ? 'Wecksignal gesendet' : 'Aufwecken'}</button>` : this.admin && c.kind !== 'wlan' && c.mac ? `<button class="btn" data-act="wolon" data-v="${esc(c.key)}">${icon('power')}${this.ui.done === 'wol' ? 'Taste erscheint in etwa 30 Sekunden' : 'Aufwecken einrichten'}</button>` : ''}</div>${this.failNote()}`;
    }
    // Befunde zu Anschluss und Zugangspunkten
    findings(D, line, X) {
      const F = [], add = (l, t, d) => F.push({ l, t, d }), ev = line.ev.filter((e) => !e.auto);
      if (this.st('is_connected')?.state === 'off') add('crit', 'Das Internet ist getrennt', 'Prüfe Störungsmeldungen deines Anbieters und die Ereignisse in der FRITZ!Box.');
      if (ev.length > 3) add(ev.length > 14 ? 'crit' : 'warn', `${nf(ev.length)} ungeplante Neuverbindungen in 7 Tagen`, 'Üblich ist höchstens eine pro Tag, und dann immer zur gleichen Zeit. Die Karte „Leitung“ zeigt die Zeitpunkte.');
      const nm = [num(this.st('link_noise_margin_received')), num(this.st('link_noise_margin_sent'))].filter((v) => v != null), lo = Math.min(...nm);
      if (nm.length && lo < 6) add(lo < 4 ? 'crit' : 'warn', `Störabstand der Leitung nur ${nf(lo, 1)} dB`, 'Unter 6 dB steigt das Risiko für Abbrüche. Prüfe TAE-Dose und Kabel, danach sprich den Anbieter an.');
      if (D.net.length) { const l = D.net[D.net.length - 1]; add('warn', `${plural(D.net.length, 'Ausfall', 'Ausfälle')} mit vielen Geräten zugleich`, `Zuletzt ${fDate(l.t)} mit ${l.n} Geräten. Das passt zu Neustart, Kanalwechsel oder einem Problem am Zugangspunkt. Einzelnen Geräten wird das nicht angerechnet.`); }
      apStats(X, this.cfg).filter((p) => p.weak >= 2 && p.weak / p.sn >= 0.3).forEach((p) => add('warn', `${p.ap}: ${p.weak} von ${p.sn} WLAN-Geräten mit schwachem Signal`, 'Der Zugangspunkt steht ungünstig, oder die Geräte hängen am falschen. Ändere den Standort oder ergänze einen Repeater.'));
      Object.entries(mesh.v?.up || {}).forEach(([n, u]) => { if (u.sig != null && u.sig < (this.cfg.signal_weak ?? -75)) add('crit', `${n} ist schwach angebunden (${nf(u.sig)} dBm)`, `Alle Geräte an diesem Repeater werden dadurch langsamer. Stell ihn näher an ${u.to} oder verbinde ihn per LAN-Kabel.`); });
      const pk = peakHour(X); if (pk.clear) add('warn', `Aussetzer häufen sich zwischen ${pk.best} und ${(pk.best + 2) % 24} Uhr`, `${pk.val} von ${pk.sum} liegen in diesem Zeitfenster. Das spricht für etwas Regelmäßiges wie Zeitschaltung, Backup oder automatische Kanalwahl.`);
      return F;
    }
    fd(F) { return F.map((f) => `<div class="fd">${icon({ crit: 'bad', warn: 'warn', good: 'ok' }[f.l], 'c-' + f.l)}<div><b>${esc(f.t)}</b><span class="cap">${esc(f.d)}</span></div></div>`).join(''); }
  }

  /* ───────────── 1 · Überblick ───────────── */
  class Overview extends Card {
    get vendors() { return true; }
    static form = JUDGE;
    async load() { const [D, line] = await Promise.all([this.insight(24), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const con = this.st('is_connected'), on = this.clients().filter((c) => c.online), d = this.data;
      const X = d ? judge(this.clients(), d.D, this.cfg) : [], F = d ? this.findings(d.D, d.line, X) : [], N = (k) => X.filter((x) => x.a.cls === k).length;
      const nm = [num(this.st('link_noise_margin_received')), num(this.st('link_noise_margin_sent'))].filter((v) => v != null), un = d ? d.line.ev.filter((e) => !e.auto).length : 0;
      const net = !con || bad(con.state) ? null : con.state !== 'on' ? 0 : Math.max(10, 100 - Math.min(45, un * 4) - (nm.length && Math.min(...nm) < 4 ? 25 : nm.length && Math.min(...nm) < 6 ? 8 : 0));
      const sg = on.filter((c) => c.signal != null).map((c) => [0, 15, 60, 100, 100][sigLevel(c.signal, this.cfg).n]), wifi = sg.length ? avg(sg) : null;
      const stab = X.length ? avg(X.map((x) => 100 - Math.min(100, Math.max(0, x.h.drops.length - 1) * 15))) : null;
      const R = [['Internet', net, 'k1', 84], ['WLAN-Signal', wifi, 'k3', 66], ['Stabilität', stab, 'k2', 48]];
      const title = con?.state === 'off' ? 'Kein Internet' : !d ? 'Dein Netz' : N('crit') ? `${plural(N('crit'), 'Gerät hat', 'Geräte haben')} Probleme` : F.length || N('warn') ? 'Läuft, mit kleinen Schwächen' : 'Dein Netz läuft rund';
      const up = this.st('connection_uptime'), nw = newDevices(this.hass, this.m, this.box, this.clients());
      const worst = X.filter((x) => x.a.cls === 'crit' || x.a.cls === 'warn');
      return `<div class="hero"><svg viewBox="0 0 200 200" role="img" aria-label="${R.map(([l, v]) => `${l} ${v == null ? 'nicht gemessen' : nf(v) + ' Prozent'}`).join(', ')}">${R.map(([, v, k, r]) => { const c = 2 * Math.PI * r; return `<circle class="ring bg" cx="100" cy="100" r="${r}"/>${v == null ? '' : `<circle class="ring fg ${k}" cx="100" cy="100" r="${r}" transform="rotate(-90 100 100)" stroke-dasharray="${(c * Math.max(1, v) / 100).toFixed(1)} ${c.toFixed(1)}"/>`}`; }).join('')}</svg>
      <div><h2>${esc(this.cfg.title || title)}</h2><div class="cap">${esc(this.box.name)} · ${plural(on.length, 'Gerät', 'Geräte')} online</div><div class="legend">${R.map(([l, v, k]) => `<div class="${k}"><i></i><span><b>${v == null ? '–' : `${nf(v)} %`}</b><span class="cap">${l}</span></span></div>`).join('')}</div></div></div>
      <div class="sec tiles">${tile('Download', fRate(mbit(this.st('kb_s_received'))))}${tile('Upload', fRate(mbit(this.st('kb_s_sent'))))}${up && !bad(up.state) ? tile('Verbunden seit', fDur(since(up.state))) : ''}${nw.length ? tile('Neu im Netz', plural(nw.length, 'Gerät', 'Geräte'), esc(this.who(nw[0].c).maker || nw[0].c.name)) : d?.line.avail != null ? tile('Verfügbarkeit', `${nf(d.line.avail, d.line.avail > 99.99 ? 0 : 2)} %`, 'letzte 7 Tage') : ''}</div>
      ${!d ? this.wait('Verlauf wird ausgewertet …') : `${F.length ? sec('Das fällt auf', this.fd(F.slice(0, 2)), F.length > 2 ? `und ${F.length - 2} weitere in der Analyse` : '') : ''}
      ${worst.length ? sec('Geräte im Blick', `<div class="devs">${worst.slice(0, 4).map((x) => this.dev(x.c, x.a.why.join(' · '), '', `<span class="score c-${x.a.cls}"><span>${x.a.score}</span></span>`)).join('')}</div>`, worst.length > 4 ? `${worst.length} insgesamt` : '') : ''}`}`;
    }
  }

  /* ───────────── 2 · Internet ───────────── */
  class Internet extends Card {
    static form = [{ name: 'hide_ip', selector: { boolean: {} } }];
    every() { return 2 * MIN; }
    async load() {
      const t1 = Date.now(), t0 = t1 - HOUR, d = this.box.r.kb_s_received, u = this.box.r.kb_s_sent, S = this.hass.states;
      if (!d && !u) return {};
      const h = await history(this.hass, [d, u], t0, t1);
      return { d: buckets(h[d], t0, t1, 60, rateFactor(S[d])), u: buckets(h[u], t0, t1, 60, rateFactor(S[u])) };
    }
    flow(k, ic, label, role, maxRole, pts) {
      const v = mbit(this.st(role)), max = mbit(this.st(maxRole)), [n, u] = rateParts(v), pct = v != null && max ? Math.min(100, v / max * 100) : null;
      return `<div class="flow ${k}"><div class="lb">${icon(ic)}<span class="t">${label}</span></div><div class="big" style="color:var(--tx)">${n}<small>${u}</small></div>${pts ? spark(pts, k, 200, 58) : '<div class="spark"></div>'}
        ${pct != null ? `<div class="meter"><i style="width:${pct.toFixed(1)}%"></i></div><div class="cap">${nf(pct)} % von ${fRate(max)}</div>` : ''}</div>`;
    }
    ip(l, st) {
      if (!st || bad(st.state)) return '';
      return this.cfg.hide_ip && !this.ui.ip ? `<button class="tile" data-act="flip" data-v="ip"><span class="cap">${l}</span><b>Anzeigen</b></button>` : tile(l, esc(st.state), '', 'sm');
    }
    html() {
      const c = this.st('is_connected'), l = this.st('is_linked'), up = this.st('connection_uptime'), type = this.st('connection_type');
      const p = !c || bad(c.state) ? pill('', 'Status unbekannt') : c.state === 'on' ? pill('good', 'Verbunden') : pill('crit', l?.state === 'on' ? 'Leitung da, kein Internet' : 'Getrennt');
      const has = this.box.r.kb_s_received || this.box.r.kb_s_sent;
      return `${this.head('Internet', p, type && !bad(type.state) ? `über ${esc(type.state)}` : '')}
      ${has ? `<div class="flows">${this.flow('k1', 'down', 'Download', 'kb_s_received', 'max_kb_s_received', this.data?.d)}${this.flow('k2', 'up', 'Upload', 'kb_s_sent', 'max_kb_s_sent', this.data?.u)}</div>` : this.note('Diese FRITZ!Box liefert keine Durchsatzwerte. Aktiviere dort „Statusinformationen über UPnP übertragen“.')}
      <div class="sec tiles">${up && !bad(up.state) ? tile('Verbunden seit', fDur(since(up.state)), fDate(up.state)) : ''}${this.ip('IPv4', this.st('external_ip'))}${this.ip('IPv6', this.st('external_ipv6'))}</div>
      <div class="btns">${this.armBtn(this.box.r.reconnect, 'refresh', 'Neu verbinden', 'Internet kurz trennen?')}</div>${this.failNote()}`;
    }
  }

  /* ───────────── 3 · Datenverkehr ───────────── */
  class Traffic extends Card {
    static form = [{ name: 'hours', selector: opts({ 1: '1 Stunde', 6: '6 Stunden', 24: '24 Stunden', 168: '7 Tage' }) }];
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
        D = f(d); U = f(u); if (!D.length && !U.length) throw new Error('Noch keine Langzeitstatistik vorhanden');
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
      const d = this.data, rg = this.seg('range', this.ui.range, { 1: '1 Std.', 6: '6 Std.', 24: '24 Std.', 168: '7 Tage' });
      if (!this.box.r.kb_s_received && !this.box.r.kb_s_sent) return this.head('Datenverkehr') + '<div class="empty">Keine Durchsatz-Sensoren vorhanden.</div>';
      const vals = (p) => (p || []).map((q) => q[1]).filter((v) => v != null), mx = (p) => vals(p).length ? Math.max(...vals(p)) : null, V = d?.vol, wk = V?.week.some((x) => x.d != null) ? V.week : null;
      const top = wk && Math.max(...wk.map((x) => (x.d || 0) + (x.u || 0)), 0.1), pk = this.ui.range > 24 ? 'Höchstes Stundenmittel' : 'Spitze';
      return `${this.head('Datenverkehr', rg)}
      <div class="lg"><span><span class="key k1"></span>Download</span><span><span class="key k2"></span>Upload</span><span class="sp"></span><span>Mbit/s</span></div>
      <div class="plot">${d ? chart({ w: this.pw(), h: 230, t0: d.t0, t1: d.t1, long: this.ui.range > 24, series: [{ name: 'Download', c: 'k1', pts: d.D }, { name: 'Upload', c: 'k2', pts: d.U }] }) : this.wait()}<div class="tip" data-k="tip" data-static></div></div>
      ${d ? `<div class="cap" style="margin-top:14px">${pk}: ↓ ${fRate(mx(d.D))}, ↑ ${fRate(mx(d.U))}</div>` : ''}
      ${wk ? sec('Datenvolumen pro Tag', `<div class="cols">${wk.map((x) => { const s = (x.d || 0) + (x.u || 0); return `<div class="col" title="↓ ${fSize(x.d)}, ↑ ${fSize(x.u)}"><b>${x.d == null && x.u == null ? '–' : nf(s, s < 10 ? 1 : 0)}</b><div class="st">${s ? `<i class="k2" style="height:${((x.u || 0) / top * 100).toFixed(1)}%"></i><i class="k1" style="height:${((x.d || 0) / top * 100).toFixed(1)}%"></i>` : ''}</div>${new Date(x.t).toLocaleDateString('de-DE', { weekday: 'short' })}</div>`; }).join('')}</div>`, 'GB') : ''}
      ${V?.sum ? `<div class="sec tiles">${tile(V.partial ? 'Diesen Monat erfasst' : 'Dieser Monat', fSize(V.sum))}${V.avg != null ? tile('Pro Tag im Schnitt', fSize(V.avg)) : ''}${V.proj != null ? tile('Hochrechnung Monatsende', fSize(V.proj)) : ''}</div>` : ''}`;
    }
    pw() { return Math.max(220, this.w || 400); }
    after() {
      const p = this.shadowRoot.querySelector('.plot'); if (!p || p._on) return; p._on = true;
      const tip = p.querySelector('.tip'), hide = () => { tip.innerHTML = ''; };
      p.addEventListener('pointermove', (e) => {
        const d = this.data; if (!d?.D.length) return;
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
    static form = [{ name: 'tariff_down', selector: num_(1, 10000, 'Mbit/s') }, { name: 'tariff_up', selector: num_(1, 10000, 'Mbit/s') }];
    load() { return lineWeek(this.hass, this.box); }
    scale(l, v, f, stops, max) {
      if (v == null) return ''; const [c, t] = f(v), pos = Math.min(98, Math.max(2, v / max * 100));
      return `<div class="tile scale"><span class="cap">${l}</span><b>${nf(v, 1)} dB</b><div class="tr">${stops.map(([k, w]) => `<i class="b-${k}" style="flex:${w}"></i>`).join('')}<i class="p" style="left:${pos}%"></i></div><small class="c-${c}" style="font-weight:600">${t}</small></div>`;
    }
    rate(k, l, link, max, tariff) {
      const v = mbit(this.st(link)) ?? mbit(this.st(max)), m = mbit(this.st(max)), [n, u] = rateParts(v), use = m ?? v, pct = tariff && use != null ? use / tariff * 100 : null;
      return `<div class="flow ${k}"><div class="lb">${icon(k === 'k1' ? 'down' : 'up')}<span class="t">${l}</span></div><div class="big" style="color:var(--tx)">${n}<small>${u}</small></div>${pct != null ? `<div class="meter" style="margin-top:14px"><i style="width:${Math.min(100, pct)}%"></i></div><div class="cap">${nf(pct)} % vom Tarif (${fRate(tariff)})</div>` : m != null ? `<div class="cap" style="margin-top:6px">davon nutzbar ${fRate(m)}</div>` : ''}</div>`;
    }
    html() {
      const v = (r) => num(this.st(r)), type = this.st('connection_type')?.state, con = this.st('is_connected'), d = this.data, ev = d?.ev, un = ev?.filter((e) => !e.auto) || [], auto = (ev?.length || 0) - un.length;
      const nd = v('link_noise_margin_received'), nu = v('link_noise_margin_sent'), ad = v('link_attenuation_received'), au = v('link_attenuation_sent'), dsl = [nd, nu, ad, au].some((x) => x != null);
      const worst = [nd, nu].filter((x) => x != null).map((x) => rateNoise(x)[0]), d1 = un.filter((e) => e.t > Date.now() - DAY).length;
      const state = !con || bad(con.state) ? ['', 'Status unbekannt'] : con.state === 'off' ? ['crit', 'Getrennt'] : worst.includes('crit') || d1 >= 3 ? ['crit', 'Instabil'] : worst.includes('warn') || un.length >= 4 ? ['warn', 'Beobachten'] : ev ? ['good', 'Stabil'] : ['', 'Wird geprüft'];
      const NZ = [['crit', 4], ['warn', 2], ['good', 9]], AZ = [['good', 25], ['warn', 15], ['crit', 20]], day = (i) => { const t = new Date(); t.setHours(0, 0, 0, 0); return t.setDate(t.getDate() - i); };
      const wk = ev && [6, 5, 4, 3, 2, 1, 0].map((i) => { const a = day(i), b = day(i - 1); return { a, e: ev.filter((x) => x.t >= a && x.t < b) }; });
      return `${this.head('Leitung', pill(...state), type && !bad(type) ? `Anschluss über ${esc(type)}` : '')}
      <div class="flows">${this.rate('k1', 'Download', 'link_kb_s_received', 'max_kb_s_received', this.cfg.tariff_down)}${this.rate('k2', 'Upload', 'link_kb_s_sent', 'max_kb_s_sent', this.cfg.tariff_up)}</div>
      ${dsl ? sec('Leitungsqualität', `<div class="tiles">${this.scale('Störabstand ↓', nd, rateNoise, NZ, 15)}${this.scale('Störabstand ↑', nu, rateNoise, NZ, 15)}${this.scale('Dämpfung ↓', ad, rateAtt, AZ, 60)}${this.scale('Dämpfung ↑', au, rateAtt, AZ, 60)}</div>`) : /dsl/i.test(type || '') ? this.note('Störabstand und Dämpfung sind ab Werk deaktiviert. Aktiviere die vier Entitäten beim Gerät deiner FRITZ!Box, dann erscheinen sie hier.') : ''}
      ${!ev ? this.wait() : sec('Neuverbindungen', `<div class="week">${wk.map(({ a, e }) => { const n = e.filter((x) => !x.auto).length; return `<div><i class="${n > 2 ? 'c' : n ? 'w' : ''}">${e.length}</i>${new Date(a).toLocaleDateString('de-DE', { weekday: 'short' })}</div>`; }).join('')}</div>
        ${un.length ? `<div class="feed" style="margin-top:18px">${un.slice(0, 4).map((e) => `<div class="ev warn"><span>${fDate(e.t)}</span><span class="cap">${e.open ? 'dauert an' : e.dur == null ? 'kurz' : fDur(e.dur)}</span></div>`).join('')}</div>` : ''}
        ${auto ? this.note(`<b>${plural(auto, 'Trennung', 'Trennungen')} immer etwa zur gleichen Zeit</b> (gegen ${fTime(ev.find((e) => e.auto).t)} Uhr). Das ist vermutlich die automatische Trennung und zählt nicht als Störung.`) : ''}`, d.avail != null ? `${nf(d.avail, d.avail > 99.99 ? 0 : 2)} % verfügbar` : '')}`;
    }
  }

  /* ───────────── 5 · Verbindungen ───────────── */
  class Connections extends Card {
    get vendors() { return true; }
    static form = [{ name: 'group_by', selector: opts({ ap: 'Zugangspunkt', net: 'Netzwerk' }) }, ...THRESH];
    init() { this.ui.group = this.cfg.group_by === 'net' ? 'net' : 'ap'; this.ui.show ??= 'online'; this.ui.pick = ''; }
    getCardSize() { return 14; }
    // Verbindungsbaum: links und rechts vom Zugangspunkt, auf schmalen Karten darunter
    tree(groups, sub, full) {
      const w = Math.max(260, this.w || 400), wide = w >= 740, H = 62, max = full ? 1e9 : wide ? 12 : 6; let y = 0, lines = '', html = '';
      const rank = (c) => (c.online ? 0 : 1000) + (c.kind === 'lan' ? 0 : c.signal == null ? 500 : -c.signal);
      const style = (c) => { const l = c.online && c.kind !== 'lan' ? sigLevel(c.signal, this.cfg) : null; return !c.online ? ['c-none', 'weak'] : c.kind === 'lan' ? ['k3', ''] : !l ? ['c-none', ''] : l.n >= 3 ? ['c-good', ''] : l.n === 2 ? ['c-warn', 'mid'] : ['c-crit', 'weak']; };
      const pill = (c, x, yy, ww) => { const [k] = style(c); return `<button class="nd ${c.online ? '' : 'off'}" data-k="n-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}" title="${esc(c.name)}" style="left:${x}px;top:${yy}px;width:${ww}px"><span class="g ${k}">${icon(glyph(c, c.ident))}</span><span class="m"><b>${esc(c.name)}</b><span class="cap">${esc(sub(c, wide))}</span></span>${c.online && c.kind !== 'lan' ? bars(c.signal, this.cfg) : ''}</button>`; };
      for (const [g, all] of groups) {
        const L = [...all].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'de')), cut = L.length > max ? L.slice(0, max - 1) : L, rest = L.length - cut.length, n = cut.length + (rest ? 1 : 0);
        const wl = all.filter((c) => c.kind === 'wlan').length, la = all.filter((c) => c.kind === 'lan').length, info = [wl && `${wl} WLAN`, la && `${la} LAN`].filter(Boolean).join(' · ') || plural(all.length, 'Gerät', 'Geräte');
        const U = this.ui.group === 'ap' ? mesh.v?.up[g] : null, upl = U ? `über ${U.to}${U.lan ? ', LAN' : U.band ? `, ${U.band}` : ''}` : '', HH = upl ? (wide ? 94 : 76) : 56;
        const hub = (x, yy, ww) => `<div class="hub" data-k="h-${esc(g)}" style="left:${x}px;top:${yy}px;height:${HH}px;${ww ? `width:${ww}px` : ''}">${icon(this.ui.group === 'net' ? (g === 'LAN' ? 'lan' : 'wifi') : 'box')}<span style="min-width:0"><b>${esc(g)}</b><span class="cap">${info}${upl ? `<br>${esc(upl)}` : ''}</span></span></div>`;
        const more = (x, yy, ww) => `<button class="nd more" data-k="m-${esc(g)}" data-act="pick" data-v="${esc(g)}" style="left:${x}px;top:${yy}px;width:${ww}px">${rest} weitere anzeigen</button>`;
        if (wide) {
          const half = Math.ceil(n / 2), hw = Math.min(250, w * .25), gap = Math.min(110, w * .085), pw = (w - hw - 2 * gap) / 2, bh = Math.max(HH, Math.max(1, half) * H - 8), cy = y + bh / 2;
          for (let i = 0; i < n; i++) {
            const left = i < half, cnt = left ? half : n - half, k = left ? i : i - half, yy = y + (bh - (cnt * H - 8)) / 2 + k * H, my = yy + 27, x = left ? 0 : w - pw, a = left ? pw : w - pw, b = left ? pw + gap : w - pw - gap, sy = cy + (cnt > 1 ? (k / (cnt - 1) - .5) * 28 : 0), [col, ls] = i < cut.length ? style(cut[i]) : ['c-none', 'weak'];
            lines += `<path class="${col} ${ls}" d="M${b} ${sy.toFixed(1)}C${(a + b) / 2} ${sy.toFixed(1)} ${(a + b) / 2} ${my} ${a} ${my}"/>`;
            html += i < cut.length ? pill(cut[i], x, yy, pw) : more(x, yy, pw);
          }
          html += hub(pw + gap, cy - HH / 2, hw); y += bh + 34;
        } else {
          html += hub(0, y, 0); const y0 = y + HH; y = y0 + 10;
          lines += `<path class="trunk" d="M20 ${y0}V${y + (n - 1) * H + 14}"/>`;
          for (let i = 0; i < n; i++) { const my = y + 27, [col, ls] = i < cut.length ? style(cut[i]) : ['c-none', 'weak']; lines += `<path class="${col} ${ls}" d="M20 ${my - 13}Q20 ${my} 33 ${my}H44"/>`; html += i < cut.length ? pill(cut[i], 44, y, w - 44) : more(44, y, w - 44); y += H; }
          y += 20;
        }
      }
      return `<div class="tree" style="height:${Math.max(0, y - (wide ? 34 : 28))}px"><svg width="${w}" height="${y}" aria-hidden="true">${lines}</svg>${html}</div>`;
    }
    html() {
      const all = clientList(this.hass, this.m).map((c) => ({ ...c, ident: this.who(c) })), on = all.filter((c) => c.online), u = this.ui, weak = (c) => c.online && sigLevel(c.signal, this.cfg)?.n === 1;
      if (!all.length) return this.head('Verbindungen') + '<div class="empty">Keine Geräte gefunden. Schalte in den Optionen der Integration die Netzwerkgeräte-Verfolgung ein.</div>';
      const noMesh = on.length > 0 && on.every((c) => c.ap === UNKNOWN_AP), gk = (c) => u.group === 'ap' ? c.ap : c.kind === 'lan' ? 'LAN' : c.ssid || 'Netzwerk unbekannt';
      const groups = [...on.reduce((m, c) => m.set(gk(c), (m.get(gk(c)) || 0) + 1), new Map())].sort((a, b) => (a[0] === UNKNOWN_AP) - (b[0] === UNKNOWN_AP) || (b[0] === this.box.name) - (a[0] === this.box.name) || b[1] - a[1]);
      if (u.pick && !groups.some(([g]) => g === u.pick)) u.pick = '';
      const q = (u.q || '').toLowerCase().trim(), F = { online: (c) => c.online, wlan: (c) => c.online && c.kind === 'wlan', lan: (c) => c.online && c.kind === 'lan', weak, offline: (c) => !c.online, ...Object.fromEntries(Object.values(BAND).map((b) => [b, (c) => c.online && c.band === b])) }, inG = (c) => !u.pick || gk(c) === u.pick, n = (k) => all.filter((c) => F[k](c) && inG(c)).length;
      const list = all.filter((c) => (q || (F[u.show] || F.online)(c)) && inG(c) && (!q || [c.name, c.ip, c.mac, c.host, c.ssid, c.ap, c.ident.maker, c.ident.hint].join(' ').toLowerCase().includes(q)));
      const lim = u.more || q ? 1e9 : 8;
      const sub = (c, wide) => !c.online ? (c.last ? `zuletzt vor ${fDur(since(c.last))}` : 'offline') : [c.ident.generic && (c.ident.maker || c.ident.hint), c.kind === 'lan' && (c.port ? `LAN ${c.port}` : 'LAN'), c.band, c.guest && 'Gast', c.down != null ? fRate(c.down) : c.maxDown != null ? `bis ${fRate(c.maxDown)}` : '', (wide || noMesh) && c.ip].filter(Boolean).join(' · ') || c.ip || kindT(c);
      const T = [...list.reduce((m, c) => m.set(gk(c), [...(m.get(gk(c)) || []), c]), new Map())], ord = new Map(groups.map(([g], i) => [g, i])); T.sort((a, b) => (ord.get(a[0]) ?? 99) - (ord.get(b[0]) ?? 99));
      const lg = (k, l, d = '') => `<span><svg viewBox="0 0 28 6" class="${k}" aria-hidden="true"><path d="M2 3H26" ${d ? `stroke-dasharray="${d}"` : ''}/></svg>${l}</span>`;
      return `${this.head('Verbindungen', noMesh ? '' : this.seg('group', u.group, { ap: 'Zugangspunkt', net: 'Netzwerk' }), `${nf(on.length)} von ${nf(all.length)} Geräten online`)}
      ${noMesh ? this.note('Die FRITZ!Box liefert keine Mesh-Informationen, deshalb fehlen Zugangspunkt und Verbindungsart. Ist in den Optionen der Integration die „alte Erkennungsmethode“ aktiv, schalte sie aus.') : this.chips('pick', u.pick, [['', 'Alle', on.length], ...groups.map(([g, k]) => [g, g, k])])}
      <div style="margin-top:12px">${this.chips('show', u.show, [['online', 'Online', n('online')], ...(noMesh ? [] : [['wlan', 'WLAN', n('wlan')], ['lan', 'LAN', n('lan')], ...Object.values(BAND).filter((b) => on.some((c) => c.band === b)).map((b) => [b, b, n(b)])]), ...(all.some((c) => c.signal != null) ? [['weak', 'Schwach', n('weak')]] : []), ['offline', 'Offline', n('offline')]])}</div>
      <input type="search" placeholder="Name, Hersteller, IP oder WLAN" aria-label="Geräte suchen">
      ${!list.length ? '<div class="empty">Kein Gerät passt zu dieser Auswahl.</div>' : noMesh ? `<div class="devs" style="margin-top:18px">${list.slice(0, lim).map((c) => this.dev(c, sub(c), '')).join('')}</div>${!q && list.length > 8 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${u.more ? 'Weniger anzeigen' : `Alle ${list.length} anzeigen`}</button></div>` : ''}`
        : `${this.tree(T, sub, !!(u.pick || q))}${u.show === 'offline' ? '' : `<div class="lines">${lg('k3', 'LAN')}${lg('c-good', 'WLAN gut')}${lg('c-warn', 'mittel', '6 5')}${lg('c-crit', 'schwach', '1 6')}</div>`}`}`;
    }
  }

  /* ───────────── 6 · Analyse ───────────── */
  class Analysis extends Card {
    get vendors() { return true; }
    static form = [{ name: 'hours', selector: opts({ 24: '24 Stunden', 72: '3 Tage', 168: '7 Tage' }) }, ...JUDGE];
    init() { this.ui.range = Number(this.cfg.hours) || 24; this.ui.tab ??= 'dev'; }
    getCardSize() { return 12; }
    async load() { const [D, line] = await Promise.all([this.insight(this.ui.range), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const rg = this.seg('range', this.ui.range, { 24: '24 Std.', 72: '3 Tage', 168: '7 Tage' }), d = this.data;
      if (!d) return this.head('Analyse', rg) + this.wait('Verlauf wird ausgewertet …');
      const X = judge(this.clients(), d.D, this.cfg), N = (k) => X.filter((x) => x.a.cls === k).length, F = this.findings(d.D, d.line, X), tab = this.ui.tab, big = (k, l) => `<div class="tile"><b style="font-size:34px;line-height:1.1">${N(k)}</b><small><span class="key c-${k}"></span>${l}</small></div>`;
      const noSig = X.filter((x) => x.c.kind === 'wlan' && !x.c.r.signal_strength).length, issues = X.filter((x) => x.a.cls === 'crit' || x.a.cls === 'warn'), aps = apStats(X, this.cfg), pk = peakHour(X);
      let body = '';
      if (tab === 'dev') { const L = this.ui.all ? X : issues; body = `${L.length ? `<div class="devs">${L.map((x) => this.dev(x.c, x.a.why.join(' · ') || (x.a.blind ? 'Signal nicht gemessen' : 'keine Auffälligkeiten'), '', `<span class="score c-${x.a.cls}"><span>${x.a.score}</span></span>`)).join('')}</div>` : this.fd([{ l: 'good', t: 'Kein Gerät ist auffällig', d: 'Weder schwache Signale noch wiederholte Aussetzer.' }])}<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="all">${this.ui.all ? 'Nur auffällige' : `Alle ${X.length} Geräte anzeigen`}</button></div>`; }
      else if (tab === 'net') body = this.fd(F.length ? F : [{ l: 'good', t: 'Anschluss und Zugangspunkte sind unauffällig', d: 'Keine gehäuften Ausfälle, keine Schwäche an der Leitung.' }]);
      else if (tab === 'ap') body = aps.length ? `<div class="tiles aps">${aps.map((p) => { const l = sigLevel(p.s, this.cfg); return `<div class="tile"><b>${esc(p.ap)}</b><small>${plural(p.n, 'Gerät', 'Geräte')}</small><div style="display:flex;align-items:center;gap:12px;margin-top:18px">${bars(p.s, this.cfg)}<span>${p.s == null ? 'Signal nicht gemessen' : `${nf(p.s)} dBm, ${l.t}`}</span></div><small style="margin-top:8px">${plural(p.dr, 'Aussetzer', 'Aussetzer')}${p.weak ? ` · ${p.weak} mit schwachem Signal` : ''}</small></div>`; }).join('')}</div>` : '<div class="empty">Keine Mesh-Informationen vorhanden.</div>';
      else { const m = Math.max(...pk.n, 1); body = pk.sum ? `<div class="hours" role="img" aria-label="Aussetzer nach Uhrzeit">${pk.n.map((v, i) => `<i class="${v ? 'on' : ''}" style="height:${v / m * 100}%" title="${i} bis ${i + 1} Uhr: ${v}"></i>`).join('')}</div><div class="hx"><span>0 Uhr</span><span>6</span><span>12</span><span>18</span><span>24</span></div><p style="margin:18px 0 0">${pk.clear ? `Die meisten Aussetzer liegen zwischen ${pk.best} und ${(pk.best + 2) % 24} Uhr (${pk.val} von ${pk.sum}).` : `${pk.sum} Aussetzer, über den Tag verteilt. Ein festes Zeitmuster ist nicht zu erkennen.`}</p>` : this.fd([{ l: 'good', t: 'Keine Aussetzer im Zeitraum', d: 'Für ein Zeitmuster gibt es nichts auszuwerten.' }]); }
      return `${this.head('Analyse', rg, `${plural(X.length, 'Gerät', 'Geräte')} ausgewertet`)}
      <div class="tiles">${big('crit', 'schlecht')}${big('warn', 'beobachten')}${big('good', 'stabil')}${N('none') ? big('none', 'ohne Signalwert') : ''}</div>
      <div style="margin:30px 0 20px">${this.chips('tab', tab, [['dev', 'Geräte', issues.length], ['net', 'Netz', F.length], ['ap', 'Zugangspunkte'], ['time', 'Uhrzeiten']])}</div>${body}
      ${noSig && (tab === 'dev' || tab === 'ap') ? this.note(`<b>Für ${plural(noSig, 'WLAN-Gerät', 'WLAN-Geräte')} fehlt die Signalstärke.</b> Einschalten kannst du sie in der Karte „Geräteverwaltung“ unter „Aufräumen“.`) : ''}
      <div class="cap" style="margin-top:22px">Als Aussetzer zählt, wenn ein Gerät weniger als ${this.cfg.short_drop ?? 30} Minuten offline war. Ganz kurze Unterbrechungen sieht Home Assistant nicht.</div>`;
    }
  }

  /* ───────────── 7 · Aktivität ───────────── */
  class Activity extends Card {
    get vendors() { return true; }
    static form = [{ name: 'ignore', selector: { entity: { multiple: true, filter: { integration: 'fritz', domain: 'device_tracker' } } } }];
    async load() { const [D, line] = await Promise.all([this.insight(24), lineWeek(this.hass, this.box)]); return { D, line }; }
    html() {
      const cl = this.clients(), d = this.data, on = cl.filter((c) => c.online).length;
      if (!d) return this.head('Aktivität') + this.wait();
      const { D, line } = d, n = 96, w = (D.t1 - D.t0) / n, cnt = Array.from({ length: n }, (_, i) => { const t = D.t0 + (i + .5) * w; return [t, cl.reduce((q, c) => { const r = D.dev[c.key]?.rows || []; let s = null; for (const x of r) { if (x.t > t) break; s = x.s; } return q + (s === 'home'); }, 0)]; });
      const V = cnt.map((x) => x[1]), nw = newDevices(this.hass, this.m, this.box, cl);
      const ev = [...line.ev.filter((e) => e.t > D.t0).map((e) => ({ t: e.t, c: e.auto ? '' : 'warn', x: e.auto ? 'Automatische Neuverbindung' : 'Internet neu verbunden' })), ...D.net.map((e) => ({ t: e.t, c: 'crit', x: `${e.n} Geräte gleichzeitig weg` }))];
      for (const c of cl) { const h = D.dev[c.key]; if (!h) continue; const skip = new Set(dropsOf(h.rows, (this.cfg.short_drop ?? 30) * MIN).flatMap((x) => [x.t, x.t + x.dur])); h.rows.forEach((r, i) => { const p = h.rows[i - 1]; if (!p || skip.has(r.t) || r.s === p.s) return; if (r.s === 'home' && p.s === 'not_home') ev.push({ t: r.t, c: 'good', x: `${c.name} ist online` }); else if (r.s === 'not_home' && p.s === 'home') ev.push({ t: r.t, c: '', x: `${c.name} ist offline` }); }); }
      ev.sort((a, b) => b.t - a.t);
      const top = cl.map((c) => ({ c, v: D.dev[c.key]?.today || 0, s: D.dev[c.key]?.share ?? 100 })).filter((x) => x.v > 0 && x.s < 90).sort((a, b) => b.v - a.v).slice(0, 5), mx = top[0]?.v || 1;
      return `${this.head('Aktivität', '', 'letzte 24 Stunden')}
      <div class="flow k1"><div class="big" style="color:var(--tx)">${on}<small>Geräte online</small></div>${spark(cnt, 'k1', 400, 70, 0, Math.max(...V) * 1.1)}<div class="hx"><span>${fTime(D.t0)}</span><span>zwischen ${Math.min(...V)} und ${Math.max(...V)}</span><span>jetzt</span></div></div>
      ${nw.length ? sec('Neu im Netz', `<div class="devs">${nw.slice(0, 4).map((x) => this.dev(x.c, `${idText(this.who(x.c), x.c.name)} · seit ${fDate(x.t)}`, '')).join('')}</div>`, 'letzte 7 Tage') : ''}
      ${top.length ? sec('Heute online', top.map((x) => `<div style="margin-top:14px"><div style="display:flex;gap:12px;margin-bottom:7px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.c.name)}</span><span class="cap" style="margin-left:auto;white-space:nowrap">${fDur(x.v)}</span></div><div class="meter k1" style="margin:0"><i style="width:${x.v / mx * 100}%"></i></div></div>`).join(''), 'ohne Dauergeräte') : ''}
      ${sec('Ereignisse', ev.length ? `<div class="feed">${ev.slice(0, this.ui.more ? 40 : 6).map((e) => `<div class="ev ${e.c}"><span>${esc(e.x)}</span><span class="cap">${fTime(e.t)}</span></div>`).join('')}</div>${ev.length > 6 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? 'Weniger anzeigen' : 'Mehr anzeigen'}</button></div>` : ''}` : '<div class="cap">Keine Ereignisse.</div>')}`;
    }
  }

  const wstd = (x) => { const k = String(x || '').toLowerCase().replace(/^802\.11/, ''), n = { be: 7, ax: 6, ac: 5, n: 4 }[k.split(/[\s,/+]+/).pop()]; return !k ? '' : n ? `Wi-Fi ${n}` : `802.11${k}`; };

  /* ───────────── 8 · Steuerung ───────────── */
  const SECT = { wifi: 'WLAN', guest: 'Gäste-WLAN QR-Code', access: 'Internetzugang', ports: 'Portfreigaben', calls: 'Rufumleitungen', dial: 'Anrufen' };
  class Control extends Card {
    static form = [{ name: 'sections', selector: opts(SECT, true) }];
    getCardSize() { return 10; }
    top(t, sub) { return `<div class="hd"><div><h2>${t}</h2><div class="cap">${sub}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="Schließen">${icon('x')}</button></div>`; }
    modal() {
      const armed = (id) => this.ui.arm === id, go = (id, l, q, pri = 'pri') => `<button class="btn ${armed(id) ? 'arm' : pri}" data-k="b-${id}" data-act="${id}">${armed(id) ? q : l}</button>`, bad_ = this.failNote();
      if (this.ui.m === 'gpw') return `${this.top('Gäste-Passwort', 'Gilt für das Gäste-WLAN deiner FRITZ!Box')}${this.ui.ok ? this.note(`<b>Passwort geändert.</b> ${this.ui.ok === 'auto' ? 'Das neue Passwort steckt im QR-Code für Gäste. Er wird kurz danach aktualisiert.' : 'Verbundene Gäste müssen es neu eingeben.'}`) : `<div class="edit"><input name="gp" data-k="gp" placeholder="Neues Passwort, 8 bis 63 Zeichen" aria-label="Neues Gäste-Passwort" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="63"></div><div class="btns">${go('gpwset', 'Übernehmen', 'Wirklich ändern?')}${go('gpwauto', 'Zufällig erzeugen', 'Wirklich ersetzen?', '')}</div>${this.note('Das bisherige Passwort gilt danach nicht mehr.')}`}${bad_}`;
      if (this.ui.m === 'dial') return `${this.top('Nummer anrufen', 'Zum Beispiel ein eigenes Telefon klingeln lassen')}<div class="edit"><label>Rufnummer, auch intern<input name="dn" data-k="dn" type="tel" placeholder="**611" autocomplete="off"></label><label>Sekunden<input name="ds" data-k="ds" type="number" inputmode="numeric" min="1" max="300" value="15"></label></div><div class="btns">${go('dialgo', this.ui.ok === 'dial' ? 'Es klingelt …' : 'Anrufen', 'Wirklich anrufen?')}</div>${this.note('Dafür muss in der FRITZ!Box die Wählhilfe eingeschaltet und ein Telefon dafür ausgewählt sein. Für Anrufe nach draußen können Kosten entstehen.')}${bad_}`;
      return null;
    }
    act(a, v, el) {
      const val = (n) => this.shadowRoot.querySelector(`[name=${n}]`)?.value.trim() || '', stop = (t) => { this.fail = t; this.draw(); };
      const srv = (name, data, ok) => { this.fail = null; this.ui.ok = ok; this.draw(); return Promise.resolve(this.hass.callService('fritz', name, data)).then(() => { if (ok === 'dial') { this.ui.ok = ''; } this.draw(); }, (e) => { this.ui.ok = ''; stop(e?.message || String(e)); }); };
      if (a === 'm') { this.fail = null; this.ui.ok = ''; this.ui.arm = null; this.ui.m = v; this.draw(); }
      else if (a === 'gpwset' || a === 'gpwauto') {
        const p = val('gp'), g = this.m.nodes.find((n) => n.r.guest_qr) || this.box;
        if (a === 'gpwset' && (p.length < 8 || p.length > 63)) { stop('Das Passwort braucht 8 bis 63 Zeichen.'); return; }
        if (this.arm(a)) srv('set_guest_wifi_password', { device_id: g.id, ...(a === 'gpwset' ? { password: p } : {}) }, a === 'gpwset' ? 'set' : 'auto'); else { this.fail = null; this.draw(); }
      } else if (a === 'dialgo') {
        const n = val('dn'), t = Number(val('ds')) || 15;
        if (this.ui.ok === 'dial') return;
        if (!/^[+*#\d][\d\s*#/()-]*$/.test(n)) { stop('Bitte eine gültige Rufnummer eingeben.'); return; }
        if (t < 1 || t > 300) { stop('Bitte 1 bis 300 Sekunden eingeben.'); return; }
        if (this.arm(a)) srv('dial', { device_id: this.box.id, number: n.replace(/[\s/()-]/g, ''), max_ring_seconds: t }, 'dial'); else { this.fail = null; this.draw(); }
      } else super.act(a, v, el);
    }
    html() {
      const S = this.hass.states, show = (k) => !this.cfg.sections?.length || this.cfg.sections.includes(k), nodes = this.cfg.box ? [this.box] : this.m.nodes;
      const of = (role) => nodes.flatMap((n) => n.all.filter((e) => e.role === role && S[e.id]).map((e) => ({ id: e.id, a: S[e.id].attributes, s: S[e.id], node: n })));
      const short = (x) => { const f = x.a.friendly_name || x.id; return f.startsWith(x.node.name) ? f.slice(x.node.name.length).trim() || f : f; }, grid = (a, row) => a.length ? `<div class="tgs ${row ? 'w' : ''}">${a.join('')}</div>` : '';
      const W = of('wifi'), multi = new Set(W.map((x) => x.node.id)).size > 1, wifi = show('wifi') ? W.map((x) => this.toggle(x.id, short(x), multi ? x.node.name : wstd(x.a.standard), 'wifi')) : [];
      const det = W.length && show('wifi') ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="wd">${icon('info')}${this.ui.wd ? 'WLAN-Details ausblenden' : 'WLAN-Details'}</button></div>${this.ui.wd ? `<div class="devs" style="margin-top:14px">${W.map((x) => `<div class="dev" data-k="w-${x.id}"><span class="m"><b>${esc(short(x))}</b><span class="cap wr">${[multi && esc(x.node.name), wstd(x.a.standard) || 'Funkstandard unbekannt', x.a.bssid && `BSSID ${esc(x.a.bssid)}`, `MAC-Filter ${x.a.mac_address_control === true ? 'aktiv' : x.a.mac_address_control === false ? 'aus' : 'unbekannt'}`].filter(Boolean).join('<br>')}</span></span></div>`).join('')}</div>` : ''}` : '';
      const qr = show('guest') ? of('guest_qr')[0] : null, pic = qr && !bad(qr.s.state) && qr.a.entity_picture;
      const cl = clientList(this.hass, this.m).filter((c) => c.r.internet_access), locked = cl.filter((c) => c.access === 'off'), q = (this.ui.q || '').toLowerCase().trim();
      const vis = q ? cl.filter((c) => c.name.toLowerCase().includes(q)) : this.ui.more ? cl : [...locked, ...cl.filter((c) => c.access !== 'off')].slice(0, 4);
      const acc = show('access') && cl.length ? sec('Internetzugang', `${cl.length > 4 ? '<input type="search" placeholder="Gerät suchen" aria-label="Gerät suchen" style="margin:0 0 14px">' : ''}${grid(vis.map((c) => this.toggle(c.r.internet_access, c.name, '', 'user', 'rw')), 1)}${!q && cl.length > 4 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? 'Weniger anzeigen' : `Alle ${cl.length} anzeigen`}</button></div>` : ''}`, locked.length ? plural(locked.length, 'Gerät gesperrt', 'Geräte gesperrt') : 'niemand gesperrt') : '';
      const names = new Map(clientList(this.hass, this.m).map((c) => [c.ip, c.name])), host = (ip) => names.has(ip) ? `${names.get(ip)} (${ip})` : ip;
      const ports = show('ports') ? of('port').map((x) => this.toggle(x.id, x.a.description || short(x), `${x.a.protocol || ''} ${x.a.external_port ?? '?'} → ${x.a.internal_ip ? `${host(x.a.internal_ip)}:` : ''}${x.a.internal_port ?? '?'}`.trim(), 'port', 'rw')) : [];
      const calls = show('calls') ? of('deflection').map((x) => this.toggle(x.id, x.a.number ? `Anrufe an ${x.a.number}` : short(x), x.a.deflection_to_number ? `an ${x.a.deflection_to_number}` : '', 'phone', 'rw')) : [];
      const pw = show('guest') && this.admin && this.hass.services?.fritz?.set_guest_wifi_password && W.some((x) => /guest|gast/i.test(`${x.id} ${this.hass.entities[x.id]?.translation_key || ''}`)) ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="m" data-v="gpw">${icon('wifi')}Gäste-Passwort ändern</button></div>` : '';
      const dial = show('dial') && this.hass.services?.fritz?.dial ? sec('Telefon', `<div class="cap">Die FRITZ!Box ruft eine Nummer an und legt nach der gewählten Zeit auf.</div><div class="btns" style="margin-top:14px"><button class="btn" data-act="m" data-v="dial">${icon('phone')}Nummer anrufen</button></div>`) : '';
      const guest = pic ? `<div class="btns" style="margin-top:14px"><button class="btn" data-act="flip" data-v="qr">${icon('eye')}${this.ui.qr ? 'QR-Code ausblenden' : 'QR-Code für Gäste'}</button></div>${this.ui.qr ? `<img class="qr" alt="QR-Code für das Gäste-WLAN" src="${esc(this.hass.hassUrl ? this.hass.hassUrl(pic) : pic)}">` : ''}` : '';
      const body = `${wifi.length || guest || pw ? `<div>${grid(wifi)}${det}${guest}${pw}</div>` : ''}${acc}${sec('Portfreigaben', grid(ports, 1))}${sec('Rufumleitungen', grid(calls, 1))}${dial}`;
      return this.head('Steuerung') + this.failNote() + (body || '<div class="empty">Keine schaltbaren Entitäten gefunden.</div>');
    }
  }

  /* ───────────── 9 · Geräte ───────────── */
  class System extends Card {
    html() {
      const nodes = this.cfg.box ? [this.box] : this.m.nodes, on = clientList(this.hass, this.m).filter((c) => c.online), upd = nodes.filter((n) => this.st('update', n)?.state === 'on').length;
      return `${this.head('Box und Repeater', upd ? pill('warn', plural(upd, 'Update', 'Updates')) : nodes.some((n) => !bad(this.st('update', n)?.state)) ? pill('good', 'Aktuell') : '')}${nodes.map((n) => {
        const u = this.st('update', n), T = num(this.st('cpu_temperature', n)), b = this.st('device_uptime', n), c = on.filter((x) => x.ap === n.name), up = mesh.v?.up[n.name], ch = mesh.v?.chans[n.name], url = /^https?:\/\//.test(n.dev?.configuration_url || '') ? n.dev.configuration_url : '', v = esc(u?.attributes.installed_version || n.dev?.sw_version);
        return `<div class="unit" data-k="${esc(n.id)}"><div class="t">${icon('box')}<div><b>${esc(n.name)}</b>${n.dev?.model && n.dev.model !== n.name ? `<div class="cap">${esc(n.dev.model)}</div>` : ''}</div></div>
        <div class="tiles">${tile('FRITZ!OS', v, u?.state === 'on' ? `${esc(u.attributes.latest_version || 'Update')} verfügbar` : '')}${T != null ? tile('CPU', `${nf(T)} ${esc(this.st('cpu_temperature', n).attributes.unit_of_measurement || '°C')}`) : ''}${b && !bad(b.state) ? tile('Läuft seit', fDur(since(b.state))) : ''}${c.length ? tile('Verbunden', plural(c.length, 'Gerät', 'Geräte')) : ''}${up ? tile('Angebunden über', up.lan ? 'LAN' : up.band || 'WLAN', [esc(up.to), up.rate && fRate(up.rate), up.sig != null && `${nf(up.sig)} dBm`].filter(Boolean).join(' · ')) : ''}${ch ? tile('WLAN-Kanäle', Object.entries(ch).map(([b, k]) => `${k}`).join(' / '), Object.keys(ch).join(' / ')) : ''}</div>
        <div class="btns">${u?.state === 'on' ? `<button class="btn" data-act="more" data-v="${n.r.update}">${icon('down')}Update ansehen</button>` : ''}${this.armBtn(n.r.reboot, 'power', 'Neu starten', 'Jetzt neu starten?')}${url ? `<a class="btn" href="${esc(url)}" target="_blank" rel="noreferrer noopener">${icon('out')}Oberfläche</a>` : ''}</div></div>`;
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
      knownLabel = labels.find((l) => l.name === KNOWN)?.label_id || knownLabel; fixedLabel = labels.find((l) => l.name === FIXED)?.label_id || fixedLabel;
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
      for (const it of items) { this.ui.prog = `${ok + bad_.length + 1} von ${items.length}`; this.draw(); try { await fn(it); ok++; } catch (e) { bad_.push(e?.message || String(e)); } }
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
      if (!this.data) return this.wait('Entitäten werden geprüft …');
      if (!this.admin) return this.note('Aufräumen können nur Benutzer mit Administratorrechten.');
      const L = this.staleList(), P = L.filter((c) => this.pick.has(c.key)).length, O = this.orphans(), Q = this.sensors(), D = Object.values(this.hass.devices || {}).filter((d) => d.disabled_by === 'user' && d.model === TRACKED), url = this.box.dev?.configuration_url, R = this.ui.res;
      const N = { off: ['Gerät', 'Geräte', 'deaktiviert'], orph: ['Entität', 'Entitäten', 'gelöscht'], sens: ['Sensor', 'Sensoren', 'eingeschaltet'] };
      return `${this.ui.prog ? this.note(`<b>In Arbeit:</b> ${this.ui.prog}`) : R ? this.note(`<b>${plural(R.ok, N[R.id][0], N[R.id][1])} ${N[R.id][2]}.</b>${R.ok < R.n ? ` ${R.n - R.ok} nicht: ${esc(R.err)}` : ''}${R.id === 'sens' && R.ok ? ' Home Assistant lädt die Integration in etwa 30 Sekunden neu.' : ''}`) : ''}
      ${sec('Lange nicht gesehen', `${this.chips('stale', this.ui.stale, [['7', '7 Tage'], ['30', '30 Tage'], ['90', '90 Tage']])}
        ${L.length ? `<div class="devs" style="margin-top:14px">${L.map((c) => `<button class="dev" data-k="p-${esc(c.key)}" role="checkbox" aria-checked="${this.pick.has(c.key)}" data-act="pick" data-v="${esc(c.key)}"><span class="chk">${icon('tick')}</span><span class="m"><b>${esc(c.name)}</b><span class="cap wr">${esc(c.seen ? `zuletzt vor ${fDur(Date.now() - c.seen)}` : `kein Kontakt in den aufgezeichneten ${plural(Math.max(1, Math.floor((Date.now() - this.data.from) / DAY)), 'Tag', 'Tagen')}`)}${this.who(c).maker ? ` · ${esc(this.who(c).maker)}` : ''}</span></span></button>`).join('')}</div>
        <div class="btns" style="margin-top:16px">${this.go('off', P ? `${plural(P, 'Gerät', 'Geräte')} deaktivieren` : 'Deaktivieren', `${plural(P, 'Gerät', 'Geräte')} wirklich deaktivieren?`, P, 'pri')}<button class="btn" data-act="pickall">${P === L.length ? 'Keine auswählen' : 'Alle auswählen'}</button></div>` : '<div class="cap" style="margin-top:14px">Kein Gerät ist so lange offline.</div>'}
        ${this.note(`<b>Deaktivieren lässt sich rückgängig machen.</b> Das Gerät und seine Entitäten verschwinden aus Home Assistant. Endgültig löschst du es in der FRITZ!Box unter Heimnetz → Netzwerk. Home Assistant entfernt es danach von selbst.${/^https?:/.test(url || '') ? ` <a href="${esc(url)}" target="_blank" rel="noreferrer noopener" style="color:var(--ac)">FRITZ!Box öffnen</a>` : ''}`)}`, L.length ? plural(L.length, 'Gerät', 'Geräte') : '')}
      ${sec('Verwaiste Entitäten', !O.list.length ? '<div class="cap">Keine gefunden.</div>' : !O.safe ? this.note(`${plural(O.list.length, 'Entität ist', 'Entitäten sind')} gerade ohne Daten. Das sieht nach einer Störung der Integration aus, deshalb ist Löschen gesperrt.`) : `<div class="cap">Die Integration liefert sie nicht mehr. Einstellungen dieser Entitäten gehen beim Löschen verloren.</div><ul style="margin-top:10px">${O.list.slice(0, 8).map((e) => `<li>${esc(this.hass.states[e.entity_id]?.attributes.friendly_name || e.entity_id)}<div class="cap" style="overflow-wrap:anywhere">${esc(e.entity_id)}</div></li>`).join('')}</ul>${O.list.length > 8 ? `<div class="cap">und ${O.list.length - 8} weitere</div>` : ''}<div class="btns" style="margin-top:16px">${this.go('orph', `${plural(O.list.length, 'Entität', 'Entitäten')} löschen`, 'Endgültig löschen?', O.list.length)}</div>`)}
      ${Q.length ? sec('Sensoren für die Analyse', `<div class="cap">Signalstärke, Linkrate und Leitungswerte sind ab Werk ausgeschaltet. Ohne sie kann die Analyse nur Aussetzer bewerten. Mehr Sensoren bedeuten auch mehr Daten in der Datenbank.</div><div class="btns" style="margin-top:16px">${this.go('sens', `${plural(Q.length, 'Sensor', 'Sensoren')} einschalten`, `${Q.length} jetzt einschalten?`, Q.length)}</div>`) : ''}
      ${D.length ? sec('Deaktivierte Geräte', `<div class="devs">${D.map((d) => `<div class="dev" data-k="x-${esc(d.id)}"><span class="m"><b>${esc(d.name_by_user || d.name)}</b><span class="cap">deaktiviert</span></span><button class="btn" data-act="back" data-v="${esc(d.id)}">Zurückholen</button></div>`).join('')}</div>`, String(D.length)) : ''}`;
    }
    html() {
      const all = clientList(this.hass, this.m).map((c) => ({ ...c, i: this.who(c), seen: c.online ? Date.now() : this.lastSeen(c) })), un = all.filter((c) => c.i.unclear), t = this.ui.tab, q = (this.ui.q || '').toLowerCase().trim();
      if (!all.length) return this.head('Geräteverwaltung') + '<div class="empty">Keine Geräte gefunden. Schalte in den Optionen der Integration die Netzwerkgeräte-Verfolgung ein.</div>';
      const when = (c) => c.online ? `Online${c.ap !== UNKNOWN_AP ? ` über ${c.ap}` : ''}` : c.seen ? `Zuletzt vor ${fDur(Date.now() - c.seen)}${c.ap !== UNKNOWN_AP ? ` über ${c.ap}` : ''}` : 'Offline';
      const row = (c) => `<button class="dev ${c.online ? '' : 'off'}" data-k="d-${esc(c.key)}" data-act="sheet" data-v="${esc(c.key)}"><span class="tagq ${c.i.unclear ? '' : 'k'}">${icon(c.i.unclear ? 'help' : glyph(c, c.i))}</span><span class="m"><b>${esc(c.name)}</b><span class="cap wr">${esc(idText(c.i, c.name))}</span><span class="cap wr">${esc(when(c))}</span></span></button>`;
      const sort = { name: (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }), maker: (a, b) => (a.i.maker || 'zzz').localeCompare(b.i.maker || 'zzz', 'de') || a.name.localeCompare(b.name, 'de'), seen: (a, b) => (b.seen || 0) - (a.seen || 0) }[this.ui.sort];
      const L = (t === 'unclear' ? un : all).filter((c) => !q || [c.name, c.host, c.ip, c.mac, c.i.maker, c.i.hint, c.ap].join(' ').toLowerCase().includes(q)).sort(t === 'unclear' ? (a, b) => b.online - a.online || (b.seen || 0) - (a.seen || 0) : sort);
      const list = (x, n) => `<div class="devs" style="margin-top:18px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">${x.slice(0, n).map(row).join('')}</div>`;
      const body = t === 'clean' ? this.clean() : t === 'unclear' ? (un.length ? `<div class="cap">Namen ohne Aussage oder neu im Netz. Tippe ein Gerät an, um Hersteller, Zeiten und Zugangspunkte zu sehen. Benennst du es um oder markierst es als bekannt, verschwindet es hier.</div>${list(L, 1e9)}` : this.fd([{ l: 'good', t: 'Alle Geräte sind zugeordnet', d: 'Neue oder namenlose Geräte tauchen hier automatisch auf.' }]))
        : `<input type="search" placeholder="Name, Hersteller, IP oder MAC" aria-label="Geräte suchen" style="margin:0 0 12px">${this.seg('sort', this.ui.sort, { name: 'Name', maker: 'Hersteller', seen: 'Zuletzt' })}${list(L, this.ui.more || q ? 1e9 : 12)}${!q && L.length > 12 ? `<div class="btns" style="margin-top:16px"><button class="btn" data-act="flip" data-v="more">${this.ui.more ? 'Weniger anzeigen' : `Alle ${L.length} anzeigen`}</button></div>` : ''}${L.length ? '' : '<div class="empty">Kein Gerät passt zur Suche.</div>'}`;
      return `${this.head('Geräteverwaltung', '', `${plural(all.length, 'Gerät', 'Geräte')} im Netz, ${nf(un.length)} noch unklar`)}<div style="margin-bottom:22px">${this.chips('tab', t, [['unclear', 'Unklar', un.length], ['all', 'Alle', all.length], ['clean', 'Aufräumen']])}</div>${body}${t === 'clean' ? this.failNote() : ''}`;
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
      if (q.every((x) => x <= 255) && q[3] >= 1 && q[3] <= 254) out[ip] = name || prev || 'Fest vergeben';
      prev = '';
    }
    return out;
  }

  /* ───────────── 11 · IP-Adressen ───────────── */
  class Ips extends Card {
    static form = [{ name: 'dhcp_start', selector: num_(1, 254) }, { name: 'dhcp_end', selector: num_(1, 254) }, { name: 'reserved', selector: { object: {} } }];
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
      for (const [ip, v] of Object.entries(R)) { pinned.add(ip); const m = split(ip); if (m && !M.get(m[1])?.has(+m[2])) put(ip, { t: 'res', name: String(v || 'Reserviert'), online: null }); }
      // Kennt die Karte die Adresse der Box nicht, gilt .1 als belegt, damit sie nie als frei vorgeschlagen wird
      if (![...M.get(home).values()].some((l) => l.some((e) => e.t === 'box')) && !M.get(home).has(1)) put(`${home}.1`, { t: 'box', name: 'FRITZ!Box (angenommen)', online: true });
      return { M, home, lost, pinned };
    }
    // Fenster: Adresse eintragen, mehrere übernehmen, DHCP-Bereich
    modal() {
      const top = (t, sub) => `<div class="hd"><div><h2>${t}</h2><div class="cap">${sub}</div></div><span class="sp"></span><button class="x" data-act="close" aria-label="Schließen">${icon('x')}</button></div>`;
      if (this.ui.m === 'dhcp') { const R = this.range(); return `${top('DHCP-Bereich', 'Ändert nur die Anzeige, nicht die FRITZ!Box')}${R.cfg ? this.note('Der Bereich ist im Editor dieser Karte festgelegt. Lösche ihn dort, um ihn hier zu ändern.') : `<div class="edit"><label>Von (letzte Zahl)<input name="da" type="number" inputmode="numeric" min="1" max="254" value="${R.a}"></label><label>Bis (letzte Zahl)<input name="db" type="number" inputmode="numeric" min="1" max="254" value="${R.b}"></label></div><div class="btns"><button class="btn pri" data-act="dhcpsave">Speichern</button></div>`}${this.note('Den echten Bereich zeigt die FRITZ!Box unter Heimnetz → Netzwerk → Netzwerkeinstellungen in den erweiterten Einstellungen bei IPv4.')}${this.failNote()}`; }
      if (this.ui.m === 'bulk') return `${top('Feste IPs eintragen', 'Eine Adresse pro Zeile')}<div class="edit"><textarea name="bulk" data-k="bulk" placeholder="192.168.178.50 Drucker Büro&#10;.51 Kamera Garage" aria-label="Adressen und Namen"></textarea></div><div class="btns"><button class="btn pri" data-act="bulksave">Übernehmen</button></div>${this.note('Du kannst die Liste aus der FRITZ!Box unter Heimnetz → Netzwerk kopieren und hier einfügen. MAC-Adressen werden dabei übersprungen. Kontrolliere danach die Namen.')}${this.failNote()}`;
      const o = Number(this.ui.cell); if (!o) return null;
      const { M, home, lost, pinned } = this.nets(), net = M.has(this.ui.net) ? this.ui.net : home, ip = `${net}.${o}`, l = M.get(net).get(o), R = this.range(), inD = net === home && o >= R.a && o <= R.b;
      if (l) return `${top(ip, esc(l.map((e) => e.name).join(', ')))}<div class="devs">${l.map((e) => e.c ? this.dev(e.c, e.online ? 'online' : 'offline', '') : `<div class="dev"><span class="m"><b>${esc(e.name)}</b><span class="cap wr">${e.t === 'box' ? 'FRITZ!Box oder Repeater' : e.t === 'res' ? 'von dir eingetragen' : e.dis ? 'in Home Assistant deaktiviert, letzte bekannte Adresse' : 'offline, letzte bekannte Adresse'}</span></span></div>`).join('')}</div>${(pinned.has(ip) && book.v?.res[ip] != null) || l.some((e) => e.old) ? `<div class="btns"><button class="btn" data-act="unres" data-v="${ip}">Eintrag entfernen</button></div>` : ''}${this.failNote()}`;
      return `${top(ip, net !== home ? 'frei' : inD ? 'frei, im DHCP-Bereich' : 'frei, außerhalb des DHCP-Bereichs')}<div>${inD ? 'Die FRITZ!Box kann diese Adresse jederzeit automatisch vergeben.' : 'Kein bekanntes Gerät nutzt diese Adresse.'} Ist sie in der FRITZ!Box schon fest vergeben, trage sie hier ein.</div>
        <div class="edit" style="margin-top:18px"><input name="rn" data-k="rn-${o}" placeholder="Gerätename" aria-label="Gerätename" autocomplete="off"><button class="btn pri" data-act="res" data-v="${ip}">Als vergeben eintragen</button></div>
        ${lost.length ? sec('Oder einem Gerät zuordnen', `<div class="cap" style="margin-bottom:12px">Diese Geräte kennt die FRITZ!Box, meldet aber keine Adresse.</div><div class="devs">${lost.slice(0, 30).map((e) => `<button class="dev" data-k="l-${e.mac}" data-act="assign" data-v="${e.mac}"><span class="m"><b>${esc(e.name)}</b><span class="cap">${esc(oui.map[e.mac.slice(0, 6)] || e.mac.replace(/(..)(?=.)/g, '$1:'))}</span></span></button>`).join('')}</div>`) : ''}${this.failNote()}`;
    }
    html() {
      const { M, home, lost, pinned } = this.nets(), net = M.has(this.ui.net) ? this.ui.net : home, N = M.get(net), R = this.range(), isHome = net === home, inD = (o) => isHome && o >= R.a && o <= R.b;
      const fixed = (e, o) => e.t === 'box' || e.t === 'res' || (isHome && !inD(o)) || pinned.has(`${net}.${o}`) || isFixed(this.hass, e.key);
      const at = (o) => { const l = N.get(o); if (!l) return null; const on = l.filter((e) => e.online !== false), m = (on.length ? on : l)[0]; return { o, l, m, dup: l.filter((e) => e.t === 'dev' && e.online).length > 1, fix: l.some((e) => (e.online || !on.length || pinned.has(`${net}.${o}`)) && fixed(e, o)), box: l.some((e) => e.t === 'box'), gone: !on.length }; };
      const A = Array.from({ length: 254 }, (_, i) => at(i + 1)), used = A.filter(Boolean), free = A.map((x, i) => x ? 0 : i + 1).filter(Boolean), fD = free.filter(inD), fO = free.filter((o) => !inD(o)), size = R.b - R.a + 1, full = (size - fD.length) / size * 100, dups = used.filter((x) => x.dup);
      const pad = (o) => `.${o}`, F = this.ui.f, q = (this.ui.q || '').toLowerCase().trim(), sel = Number(this.ui.cell) || 0;
      const cell = (o) => {
        if (o === 0 || o === 255) return `<span class="ipc"><i class="no">${o}</i></span>`;
        const x = A[o - 1], cl = !x ? '' : x.dup ? 'dup' : x.box ? 'box' : `${x.fix ? 'fix' : 'dyn'} ${x.gone ? 'gone' : ''}`, t = x ? `${x.l.map((e) => e.name).join(', ')}${x.gone ? ', offline' : ''}` : 'frei';
        return `<button class="ipc ${inD(o) ? 'd' : ''} ${isHome && o === R.a ? 'd0' : ''} ${isHome && o === R.b ? 'd1' : ''}" data-act="cell" data-v="${o}" aria-pressed="${sel === o}" title="${net}.${o}: ${esc(t)}" aria-label="${net}.${o}, ${esc(t)}"><i class="${cl}">${o}</i></button>`;
      };
      const hit = (x) => (F === 'all' || F === 'free' ? F === 'all' : F === 'fix' ? x.fix : F === 'dyn' ? !x.fix : x.gone) && (!q || `${net}.${x.o} ${x.l.map((e) => `${e.name} ${e.c?.mac || ''} ${e.c ? this.who(e.c).maker : ''}`).join(' ')}`.toLowerCase().includes(q));
      const row = (x) => {
        const e = x.m, i = e.c && this.who(e.c), old = x.l.filter((y) => y !== e), k = x.dup ? 'c-crit' : x.box ? '' : x.fix ? 'k3' : 'k1', can = e.key && this.admin && this.hass.devices?.[e.key] && (inD(x.o) || !isHome) && !pinned.has(`${net}.${x.o}`), mk = e.key && isFixed(this.hass, e.key);
        const info = [e.t === 'box' ? 'FRITZ!Box oder Repeater' : e.t === 'res' ? 'von dir eingetragen' : e.t === 'mem' ? (e.dis ? 'deaktiviert' : 'offline') : i.maker || (i.hint && !e.name.toLowerCase().includes(i.hint.toLowerCase()) ? `vermutlich ${i.hint}` : ''), e.old && 'letzte bekannte Adresse', e.t === 'dev' && (x.gone ? `${x.fix ? 'feste IP, ' : ''}offline${e.c.last ? `, zuletzt vor ${fDur(since(e.c.last))}` : ''}` : x.fix ? 'feste IP' : 'dynamisch')].filter(Boolean).join(' · ');
        const inner = `<span class="n ${k}"><span>${pad(x.o)}</span></span><span class="m"><b>${esc(e.name)}</b><span class="cap">${esc(info)}</span>${old.length ? `<span class="cap" style="display:block">${x.dup ? 'Doppelt vergeben, auch' : 'auch eingetragen'}: ${esc(old.map((y) => y.name).join(', '))}</span>` : ''}</span>`;
        return `<div class="ipr ${x.gone ? 'gone' : ''}" data-k="i-${x.o}">${e.c ? `<button class="o" data-act="sheet" data-v="${esc(e.c.key)}">${inner}</button>` : `<button class="o" data-act="cell" data-v="${x.o}">${inner}</button>`}${can ? `<button class="pin" data-act="fixed" data-v="${esc(e.key)}" aria-pressed="${mk}" title="${mk ? 'Markierung „Feste IP“ entfernen' : 'Als feste IP markieren'}" aria-label="${esc(e.name)}: feste IP">${icon('pin')}</button>` : ''}</div>`;
      };
      const block = (a, b) => {
        let out = '', run = 0, any = false; const flush = (end) => { if (run && !q && (F === 'all' || F === 'free')) { const n = end - run + 1; out += `<div class="free" data-k="f-${run}">${n === 1 ? pad(run) : `${pad(run)} bis ${pad(end)}`} · ${nf(n)} frei</div>`; any = true; } run = 0; };
        for (let o = a; o <= b; o++) { const x = A[o - 1]; if (!x) { run ||= o; continue; } flush(o - 1); if (hit(x)) { out += row(x); any = true; } }
        flush(b); return any ? `<div class="devs" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))">${out}</div>` : '';
      };
      const part = (t, a, b, cl = '') => { if (a > b) return ''; const h = block(a, b), n = free.filter((o) => o >= a && o <= b).length; return h ? sec(t, cl ? `<div class="${cl}">${h}</div>` : h, `${nf(n)} von ${nf(b - a + 1)} frei`) : ''; };
      const parts = isHome ? part('Vor dem DHCP-Bereich', 1, R.a - 1) + part(`DHCP-Bereich ${pad(R.a)} bis ${pad(R.b)}`, R.a, R.b, 'rng') + part('Nach dem DHCP-Bereich', R.b + 1, 254) : part('Alle Adressen', 1, 254);
      const cnt = { all: used.length, fix: used.filter((x) => x.fix).length, dyn: used.filter((x) => !x.fix).length, gone: used.filter((x) => x.gone).length, free: free.length };
      const lg = (st, l) => `<span><i style="${st}"></i>${l}</span>`, mix = (v, p) => `background:color-mix(in srgb,var(${v}) ${p}%,var(--sf))`;
      return `${this.head('IP-Adressen', '', `Netz ${net}.0`)}
      ${M.size > 1 ? `<div style="margin-bottom:20px">${this.chips('net', net, [...M].sort((a, b) => (b[0] === home) - (a[0] === home) || b[1].size - a[1].size).map(([k, v]) => [k, `${k}.x`, v.size]))}</div>` : ''}
      <div class="tiles">${tile('Vergeben', nf(used.length), `${nf(used.filter((x) => x.l.some((e) => e.online)).length)} online, ${nf(cnt.gone)} offline`)}${isHome ? `${tile('DHCP-Bereich', `${pad(R.a)} bis ${pad(R.b)}`, R.set ? `${nf(size)} Adressen` : 'Werkseinstellung angenommen')}${tile('Frei im DHCP-Bereich', nf(fD.length), `${nf(full)} % belegt`)}${tile('Frei für feste IPs', nf(fO.length), fO.length ? `nächste freie: ${net}.${fO[0]}` : 'außerhalb des DHCP-Bereichs')}` : tile('Frei', nf(free.length))}</div>
      ${lost.length ? `<div style="margin-top:14px">${this.fd([{ l: 'warn', t: `${plural(lost.length, 'Gerät', 'Geräte')} ohne gemeldete IP`, d: `${lost.slice(0, 4).map((e) => e.name).join(', ')}${lost.length > 4 ? ` und ${lost.length - 4} weitere` : ''}. ${lost.length === 1 ? 'Die Adresse kann' : 'Die Adressen können'} unten fälschlich als frei erscheinen. Tippe auf die passende Adresse und ordne das Gerät zu.` }])}</div>` : ''}
      ${dups.length ? `<div style="margin-top:14px">${this.fd(dups.map((x) => ({ l: 'crit', t: `${net}.${x.o} ist doppelt vergeben`, d: `${x.l.filter((e) => e.online).map((e) => e.name).join(' und ')} nutzen dieselbe Adresse. Gib einem der Geräte eine andere.` })))}</div>` : ''}
      ${isHome && full >= 85 ? `<div style="margin-top:14px">${this.fd([{ l: 'warn', t: `Der DHCP-Bereich ist zu ${nf(full)} % belegt`, d: 'Neue Geräte bekommen bald keine Adresse mehr. Vergrößere den Bereich oder räume alte Geräte auf.' }])}</div>` : ''}
      <div class="sec"><h3>Belegungsplan</h3><div class="ipl">${isHome ? lg('background:color-mix(in srgb,var(--s2) 30%,transparent)', 'DHCP-Bereich') : ''}${lg(mix('--s1', 42), 'dynamisch')}${lg(mix('--s3', 48), 'fest')}${lg('box-shadow:inset 0 0 0 2px var(--s1)', 'offline')}${lg('background:var(--tx)', 'FRITZ!Box')}${lg('background:var(--fill2)', 'frei')}</div>
      <div class="ipm">${Array.from({ length: 256 }, (_, o) => cell(o)).join('')}</div>
      <div class="btns" style="margin-top:18px"><button class="btn" data-act="m" data-v="bulk">${icon('pin')}Feste IPs eintragen</button><button class="btn" data-act="m" data-v="dhcp">${icon('sliders')}DHCP-Bereich ändern</button></div>
      <div class="cap" style="margin-top:14px">Tippe auf eine Adresse, um das Gerät zu sehen oder sie als vergeben einzutragen.</div></div>
      <div class="sec"><h3>Belegung im Einzelnen</h3>${this.chips('f', F, [['all', 'Alle', cnt.all], ['fix', 'Fest', cnt.fix], ['dyn', 'Dynamisch', cnt.dyn], ['gone', 'Offline', cnt.gone], ['free', 'Frei', cnt.free]])}<input type="search" placeholder="Name, IP, MAC oder Hersteller" aria-label="IP-Adressen durchsuchen"></div>
      ${parts || '<div class="empty">Keine Adresse passt zu dieser Auswahl.</div>'}${this.failNote()}
      ${this.note(`${isHome && !R.set ? '<b>DHCP-Bereich prüfen:</b> Home Assistant bekommt ihn von der FRITZ!Box nicht mitgeteilt. Angenommen ist die Werkseinstellung. Mit „DHCP-Bereich ändern“ trägst du deinen ein.<br><br>' : ''}<b>Feste IPs:</b> Adressen außerhalb des DHCP-Bereichs gelten automatisch als fest. Hast du einem Gerät in der FRITZ!Box dauerhaft eine Adresse innerhalb des Bereichs zugewiesen, markiere es mit der Nadel.<br><br><b>Frei</b> heißt: Home Assistant kennt kein Gerät mit dieser Adresse. Offline-Geräte liefert die FRITZ!Box teils ohne IP. War ein Gerät einmal online, merkt sich die Karte seine Adresse. Alle anderen trägst du selbst ein.`)}`;
    }
    act(a, v, el) {
      const val = (n) => this.shadowRoot.querySelector(`[name=${n}]`)?.value.trim() || '', edit = (fn) => { this.fail = null; return editBook(this.hass, fn).then(() => { this.clear(); this.draw(); }, (e) => { this.fail = e?.message || String(e); this.draw(); }); };
      if (a === 'cell') { const { M, home } = this.nets(), l = M.get(M.has(this.ui.net) ? this.ui.net : home).get(Number(v)); this.fail = null; if (l?.length === 1 && l[0].c && !l[0].old) super.act('sheet', l[0].key, el); else { this.ui.cell = v; this.draw(); } }
      else if (a === 'sheet') { this.ui.cell = ''; super.act(a, v, el); }
      else if (a === 'm') { this.fail = null; this.ui.m = v; this.draw(); }
      else if (a === 'res') { const n = val('rn') || 'Fest vergeben'; edit((b) => { b.res[v] = n; }); }
      else if (a === 'assign') { const { M, home, lost } = this.nets(), ip = `${M.has(this.ui.net) ? this.ui.net : home}.${this.ui.cell}`, e = lost.find((x) => x.mac === v); if (e) edit((b) => { b.dev[v] = { ip, ap: b.dev[v]?.ap || '' }; b.res[ip] = e.name; }); }
      else if (a === 'unres') { const { M } = this.nets(), m = /^(.*)\.(\d+)$/.exec(v), old = (M.get(m[1])?.get(+m[2]) || []).filter((e) => e.old).map((e) => e.mac); edit((b) => { delete b.res[v]; old.forEach((k) => delete b.dev[k]); }); }
      else if (a === 'dhcpsave') { const x = Number(val('da')), y = Number(val('db')); if (!(x >= 1 && x <= 254 && y >= 1 && y <= 254 && x < y)) { this.fail = 'Bitte zwei Zahlen von 1 bis 254 eingeben, die erste kleiner als die zweite.'; this.draw(); } else edit((b) => { b.dhcp = { a: x, b: y }; }); }
      else if (a === 'bulksave') { const L = parseIps(val('bulk'), this.nets().home); if (!Object.keys(L).length) { this.fail = 'Keine IP-Adresse gefunden.'; this.draw(); } else edit((b) => Object.assign(b.res, L)); }
      else { if (a === 'net') this.ui.cell = ''; super.act(a, v, el); }
    }
  }

  window.customCards = window.customCards || [];
  for (const [type, cls, name, description] of [
    ['fritz-overview-card', Overview, 'FRITZ! Überblick', 'Zustand des ganzen Netzes auf einen Blick'],
    ['fritz-internet-card', Internet, 'FRITZ! Internet', 'Status, Durchsatz, IP-Adressen und Neuverbindung'],
    ['fritz-traffic-card', Traffic, 'FRITZ! Datenverkehr', 'Verlauf, Tagesvolumen und Hochrechnung'],
    ['fritz-line-card', Line, 'FRITZ! Leitung', 'Tarifabgleich, Leitungsqualität und Neuverbindungen'],
    ['fritz-connections-card', Connections, 'FRITZ! Verbindungen', 'Verbindungsbaum nach Zugangspunkt oder Netzwerk'],
    ['fritz-analysis-card', Analysis, 'FRITZ! Analyse', 'Findet schlechte Verbindungen und nennt Ursachen'],
    ['fritz-activity-card', Activity, 'FRITZ! Aktivität', 'Online-Verlauf, neue Geräte und Ereignisse'],
    ['fritz-devices-card', Devices, 'FRITZ! Geräteverwaltung', 'Hersteller, unbekannte Geräte und Aufräumen'],
    ['fritz-ip-card', Ips, 'FRITZ! IP-Adressen', 'Feste und freie Adressen, DHCP-Bereich'],
    ['fritz-control-card', Control, 'FRITZ! Steuerung', 'WLAN, Internetzugang, Portfreigaben, Rufumleitungen'],
    ['fritz-system-card', System, 'FRITZ! Box und Repeater', 'Firmware, Temperatur und Neustart'],
  ]) {
    if (!customElements.get(type)) customElements.define(type, cls);
    if (!window.customCards.some((c) => c.type === type)) window.customCards.push({ type, name, description, preview: true, documentationURL: 'https://github.com/M-Rapske/fritzbox-cards' });
  }
  console.info(`%c FRITZ!Box Karten %c ${VERSION} `, 'background:#257de0;color:#fff;border-radius:3px 0 0 3px', 'background:#444;color:#fff;border-radius:0 3px 3px 0');
})();
