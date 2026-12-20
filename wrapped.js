/* ============================================================================
   TripTrail Wrapped — "3 steps to your travel video"
   1. choose how you travel (plane / motorbike / car)
   2. drop your photo album: GPS + date are read from each photo (EXIF), photos
      are grouped into stops, one photo per stop, place names are looked up
   3. preview / export (9:16, running km counter, optional music)
   Photos never leave the browser; only stop coordinates are sent to
   OpenStreetMap Nominatim to get place names (and place names you type, to
   find photos that have no location).
   Loaded after app.js and uses its globals (stops, settings, attachPhoto…).
   ========================================================================== */

const WRAP = {
  groupKm: 30,          // consecutive photos closer than this are one stop
  longLegKm: 1200,      // motorbike/car legs longer than this become flights
  shortLegKm: 200,      // plane legs shorter than this become drives
  maxPhotoSide: 1280,   // photos are downscaled before they go on the map
  proUrl: '',           // checkout link for removing the watermark (set when payments exist)
};

/* ---------------------------------------------------------------- i18n */
const I18N = {
  vi: {
    'wiz.title': 'Video hành trình của bạn trong 3 bước',
    'wiz.s1': 'Bạn đi bằng gì?',
    'wiz.s1.hint': 'Chặng quá xa để chạy xe sẽ tự chuyển sang máy bay.',
    'mode.plane': 'Máy bay', 'mode.motorcycle': 'Xe máy', 'mode.car': 'Ô tô',
    'wiz.s2': 'Chọn ảnh trong album',
    'wiz.s2.hint': 'Dùng ảnh gốc từ điện thoại để giữ vị trí GPS. Ảnh tải về từ Zalo, Messenger thường đã mất vị trí. Ảnh chỉ xử lý trên máy bạn, không tải lên đâu cả.',
    'wiz.pick': 'Chọn ảnh', 'wiz.reading': 'Đang đọc ảnh… {n}/{t}',
    'wiz.naming': 'Đang tìm tên địa điểm… {n}/{t}',
    'wiz.found': '{p} ảnh có vị trí → {s} điểm dừng.',
    'wiz.nogps': '{n} ảnh không có vị trí. Gõ nơi chụp để thêm vào, hoặc để trống để bỏ qua:',
    'wiz.where': 'Chụp ở đâu? (vd: Hà Nội)',
    'wiz.s3': 'Xem và tải video',
    'wiz.preview': 'Xem trước', 'wiz.export': 'Xuất video MP4',
    'wiz.music': 'Nhạc nền', 'wiz.music.none': 'Không nhạc — thêm nhạc trend trên TikTok/IG/FB sau',
    'wiz.music.own': 'Chọn file nhạc của bạn',
    'wiz.next': 'Tiếp', 'wiz.back': 'Quay lại', 'wiz.close': 'Đóng', 'wiz.open': '3 bước',
    'wiz.title.default': 'Hành trình {y} của tôi',
    'wiz.sub': '{km} km · {c} điểm đến · {n} quốc gia',
    'wiz.err.none': 'Không ảnh nào có vị trí. Hãy dùng ảnh gốc, hoặc gõ nơi chụp cho từng ảnh.',
    'wiz.err.two': 'Cần ít nhất 2 điểm dừng để làm video.',
    'pro.remove': 'Bỏ watermark',
    'pro.soon': 'Tính năng bỏ watermark sắp ra mắt.',
    'odo': 'Bộ đếm km',
  },
  en: {
    'wiz.title': 'Your travel video in 3 steps',
    'wiz.s1': 'How did you travel?',
    'wiz.s1.hint': 'Legs too long to drive switch to flights automatically.',
    'mode.plane': 'Plane', 'mode.motorcycle': 'Motorbike', 'mode.car': 'Car',
    'wiz.s2': 'Pick photos from your album',
    'wiz.s2.hint': 'Use original phone photos so their GPS location is kept. Photos saved from chat apps usually lose it. Photos stay on your device.',
    'wiz.pick': 'Choose photos', 'wiz.reading': 'Reading photos… {n}/{t}',
    'wiz.naming': 'Looking up places… {n}/{t}',
    'wiz.found': '{p} photos with location → {s} stops.',
    'wiz.nogps': '{n} photos have no location. Type where each was taken, or leave it empty to skip:',
    'wiz.where': 'Where? (e.g. Hanoi)',
    'wiz.s3': 'Preview and download',
    'wiz.preview': 'Preview', 'wiz.export': 'Export MP4',
    'wiz.music': 'Music', 'wiz.music.none': 'No music — add a trending sound on TikTok/IG/FB',
    'wiz.music.own': 'Use my own music file',
    'wiz.next': 'Next', 'wiz.back': 'Back', 'wiz.close': 'Close', 'wiz.open': '3 steps',
    'wiz.title.default': 'My {y} travels',
    'wiz.sub': '{km} km · {c} places · {n} countries',
    'wiz.err.none': 'No photo has a location. Use original photos, or type where each was taken.',
    'wiz.err.two': 'You need at least 2 stops for a video.',
    'pro.remove': 'Remove watermark',
    'pro.soon': 'Watermark removal is coming soon.',
    'odo': 'Km counter',
  },
};
let LANG = (localStorage.getItem('triptrail:lang') || (navigator.language || 'vi').slice(0, 2)) === 'en' ? 'en' : 'vi';
function T(key, vars = {}) {
  const str = (I18N[LANG] && I18N[LANG][key]) || I18N.en[key] || key;
  return str.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

/* ---------------------------------------------------------------- lazy libs */
function loadScript(src) {
  return new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = src; el.onload = res; el.onerror = () => rej(new Error('failed to load ' + src));
    document.head.appendChild(el);
  });
}
let heicPromise = null;
const loadHeic = () => heicPromise || (heicPromise = loadScript('vendor/heic2any.min.js'));

/* ---------------------------------------------------------------- photo reading */
const isHeic = f => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

async function readMeta(file) {
  let lat = null, lng = null, when = null;
  try {
    const m = await exifr.parse(file, { gps: true, tiff: true, exif: true, xmp: false, icc: false, iptc: false });
    if (m) {
      if (isFinite(m.latitude) && isFinite(m.longitude) && !(m.latitude === 0 && m.longitude === 0)) { lat = m.latitude; lng = m.longitude; }
      when = m.DateTimeOriginal || m.CreateDate || m.ModifyDate || null;
    }
  } catch (e) { /* unreadable metadata: treated as no location */ }
  if (!(when instanceof Date) || isNaN(when)) when = new Date(file.lastModified || Date.now());
  return { file, lat, lng, when };
}

// Decode a photo (HEIC too) and downscale it to a JPEG blob URL.
async function photoUrl(file) {
  let blob = file;
  const tryDecode = b => new Promise((res, rej) => {
    const u = URL.createObjectURL(b), img = new Image();
    img.onload = () => res({ img, u }); img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('decode')); };
    img.src = u;
  });
  let dec;
  try { dec = await tryDecode(blob); }
  catch (e) {
    if (!isHeic(file)) throw e;
    await loadHeic();
    blob = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
    if (Array.isArray(blob)) blob = blob[0];
    dec = await tryDecode(blob);
  }
  const { img, u } = dec;
  const sc = Math.min(1, WRAP.maxPhotoSide / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(u);
  const out = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  return URL.createObjectURL(out);
}

/* ---------------------------------------------------------------- grouping + naming */
function groupIntoStops(items) {
  const sorted = items.slice().sort((a, b) => a.when - b.when);
  const groups = [];
  for (const it of sorted) {
    const g = groups[groups.length - 1];
    if (g && haversine([g.lng, g.lat], [it.lng, it.lat]) < WRAP.groupKm) g.items.push(it);
    else groups.push({ lat: it.lat, lng: it.lng, items: [it] });
  }
  for (const g of groups) {
    // one photo per stop: the largest file is usually the sharpest, most detailed shot;
    // the pin goes exactly where that photo was taken (no averaging)
    g.pick = g.items.reduce((a, b) => (b.file.size > a.file.size ? b : a));
    g.lat = g.pick.lat; g.lng = g.pick.lng; g.when = g.pick.when;
  }
  return groups;
}

let lastNominatim = 0;
async function nominatim(url) {
  const wait = lastNominatim + 1100 - Date.now();       // usage policy: max 1 request / second
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const r = await fetch(url, { headers: { 'Accept-Language': LANG } });
  return r.json();
}
async function placeName(lat, lng) {
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&lat=${lat}&lon=${lng}`);
    const a = j.address || {};
    return { name: a.city || a.town || a.village || a.municipality || a.county || a.state || j.name || '', country: a.country_code || '' };
  } catch (e) { return { name: '', country: '' }; }
}
async function findPlace(q) {
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&q=${encodeURIComponent(q)}`);
    if (!j[0]) return null;
    return { lat: parseFloat(j[0].lat), lng: parseFloat(j[0].lon), name: q, country: (j[0].address || {}).country_code || '' };
  } catch (e) { return null; }
}

function legMode(transport, km) {
  if (transport === 'plane') return km < WRAP.shortLegKm ? 'car' : 'plane';
  return km > WRAP.longLegKm ? 'plane' : transport;
}

/* ---------------------------------------------------------------- wizard UI */
const wiz = { step: 1, transport: localStorage.getItem('triptrail:transport') || 'plane', located: [], unplaced: [] };

function buildWizard() {
  const el = document.createElement('div');
  el.id = 'wizard';
  el.className = 'wiz hidden';
  el.innerHTML = `
    <div class="wiz-card" role="dialog" aria-modal="true" aria-labelledby="wiz-h">
      <header class="wiz-head">
        <h2 id="wiz-h"></h2>
        <div class="wiz-lang"><button data-lang="vi">VI</button><button data-lang="en">EN</button></div>
        <button class="wiz-x" aria-label="close">✕</button>
      </header>
      <ol class="wiz-steps"><li data-s="1">1</li><li data-s="2">2</li><li data-s="3">3</li></ol>
      <section data-step="1">
        <h3 data-t="wiz.s1"></h3>
        <div class="wiz-modes">
          <button data-mode="plane"><span>✈️</span><b data-t="mode.plane"></b></button>
          <button data-mode="motorcycle"><span>🛵</span><b data-t="mode.motorcycle"></b></button>
          <button data-mode="car"><span>🚗</span><b data-t="mode.car"></b></button>
        </div>
        <p class="hint" data-t="wiz.s1.hint"></p>
      </section>
      <section data-step="2">
        <h3 data-t="wiz.s2"></h3>
        <p class="hint" data-t="wiz.s2.hint"></p>
        <button id="wiz-pick" class="btn btn-accent btn-block" data-t="wiz.pick"></button>
        <input id="wiz-files" type="file" accept="image/*,.heic,.heif" multiple class="hidden" />
        <p id="wiz-status" class="wiz-status"></p>
        <div id="wiz-unplaced" class="wiz-unplaced"></div>
      </section>
      <section data-step="3">
        <h3 data-t="wiz.s3"></h3>
        <p id="wiz-summary" class="wiz-status"></p>
        <span class="lbl" data-t="wiz.music"></span>
        <label class="wiz-radio"><input type="radio" name="wiz-music" value="none" checked /> <span data-t="wiz.music.none"></span></label>
        <label class="wiz-radio"><input type="radio" name="wiz-music" value="own" /> <span data-t="wiz.music.own"></span></label>
        <label class="switch-row"><span data-t="odo"></span><input id="wiz-odo" type="checkbox" class="switch" checked /></label>
        <div class="btnrow">
          <button id="wiz-preview" class="btn btn-ghost" data-t="wiz.preview"></button>
          <button id="wiz-export" class="btn btn-accent" data-t="wiz.export"></button>
        </div>
      </section>
      <footer class="wiz-foot">
        <button id="wiz-back" class="btn btn-ghost" data-t="wiz.back"></button>
        <button id="wiz-next" class="btn btn-accent" data-t="wiz.next"></button>
      </footer>
    </div>`;
  document.body.appendChild(el);

  el.querySelector('.wiz-x').onclick = closeWizard;
  el.addEventListener('click', e => { if (e.target === el) closeWizard(); });
  el.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { LANG = b.dataset.lang; localStorage.setItem('triptrail:lang', LANG); paintWizard(); });
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    wiz.transport = b.dataset.mode; localStorage.setItem('triptrail:transport', wiz.transport);
    applyTransport(); paintWizard();
  });
  $('#wiz-pick').onclick = () => $('#wiz-files').click();
  $('#wiz-files').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importAlbum(fs); };
  $('#wiz-back').onclick = () => { wiz.step = Math.max(1, wiz.step - 1); paintWizard(); };
  $('#wiz-next').onclick = nextStep;
  el.querySelectorAll('input[name="wiz-music"]').forEach(r => r.onchange = () => {
    if (r.value === 'own' && r.checked) $('#file-music').click();
    if (r.value === 'none' && r.checked) $('#btn-music-clear').click();
  });
  $('#wiz-odo').onchange = e => { settings.odometer = e.target.checked; scheduleSave(); };
  $('#wiz-preview').onclick = () => { closeWizard(); play(false); };
  $('#wiz-export').onclick = () => { closeWizard(); $('#btn-download').classList.add('hidden'); play(true); };
}

function paintWizard() {
  const el = $('#wizard');
  $('#wiz-h').textContent = T('wiz.title');
  el.querySelectorAll('[data-t]').forEach(n => n.textContent = T(n.dataset.t));
  el.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === LANG));
  el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === wiz.transport));
  el.querySelectorAll('section[data-step]').forEach(s => s.classList.toggle('hidden', +s.dataset.step !== wiz.step));
  el.querySelectorAll('.wiz-steps li').forEach(li => li.classList.toggle('on', +li.dataset.s <= wiz.step));
  $('#wiz-back').classList.toggle('invisible', wiz.step === 1);
  $('#wiz-next').classList.toggle('hidden', wiz.step === 3);
  $('#wiz-odo').checked = settings.odometer;
  el.querySelectorAll('.wiz-unplaced input').forEach(i => i.placeholder = T('wiz.where'));
  if (wiz.step === 3) $('#wiz-summary').textContent = tripSummary();
  paintChrome();
}

function openWizard(step = 1) { wiz.step = step; paintWizard(); $('#wizard').classList.remove('hidden'); }
function closeWizard() { $('#wizard').classList.add('hidden'); }

async function nextStep() {
  if (wiz.step === 2) {
    const ok = await placeTyped();
    if (!ok) return;
    if (stops.length < 2) { $('#wiz-status').textContent = T('wiz.err.two'); return; }
  }
  wiz.step = Math.min(3, wiz.step + 1);
  paintWizard();
}

/* ---------------------------------------------------------------- album import */
async function importAlbum(files) {
  const status = $('#wiz-status');
  $('#wiz-unplaced').innerHTML = '';
  const metas = [];
  for (let i = 0; i < files.length; i++) {
    status.textContent = T('wiz.reading', { n: i + 1, t: files.length });
    metas.push(await readMeta(files[i]));
  }
  wiz.located = metas.filter(m => m.lat != null);
  wiz.unplaced = metas.filter(m => m.lat == null);
  await rebuildStops();
  status.textContent = wiz.located.length ? T('wiz.found', { p: wiz.located.length, s: stops.length }) : T('wiz.err.none');
  renderUnplaced();
}

function renderUnplaced() {
  const box = $('#wiz-unplaced');
  box.innerHTML = '';
  if (!wiz.unplaced.length) return;
  const p = document.createElement('p'); p.className = 'hint';
  p.textContent = T('wiz.nogps', { n: wiz.unplaced.length });
  box.appendChild(p);
  wiz.unplaced.forEach((m, i) => {
    const row = document.createElement('div'); row.className = 'wiz-row';
    const th = document.createElement('img'); th.alt = '';
    photoUrl(m.file).then(u => { th.src = u; m.thumb = u; }).catch(() => {});
    const d = document.createElement('span'); d.className = 'wiz-date';
    d.textContent = m.when.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB');
    const inp = document.createElement('input'); inp.type = 'text'; inp.dataset.i = i; inp.placeholder = T('wiz.where');
    row.append(th, d, inp); box.appendChild(row);
  });
}

// Geocode the places typed for photos without GPS, then rebuild the stops.
async function placeTyped() {
  const inputs = [...document.querySelectorAll('.wiz-unplaced input')].filter(i => i.value.trim());
  if (!inputs.length) return true;
  loading(true, T('wiz.naming', { n: 0, t: inputs.length }));
  let n = 0;
  for (const inp of inputs) {
    loading(true, T('wiz.naming', { n: ++n, t: inputs.length }));
    const m = wiz.unplaced[+inp.dataset.i];
    const p = await findPlace(inp.value.trim());
    if (p) { m.lat = p.lat; m.lng = p.lng; m.typedName = inp.value.trim(); m.country = p.country; inp.closest('.wiz-row').remove(); }
    else inp.classList.add('bad');
  }
  wiz.located = wiz.located.concat(wiz.unplaced.filter(m => m.lat != null));
  wiz.unplaced = wiz.unplaced.filter(m => m.lat == null);
  await rebuildStops();
  loading(false);
  return true;
}

async function rebuildStops() {
  if (!wiz.located.length) return;
  const groups = groupIntoStops(wiz.located);
  // place names (1 request per second, so show progress)
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g.pick.typedName) { g.name = g.pick.typedName; g.country = g.pick.country || ''; continue; }
    if (!g.name) {
      loading(true, T('wiz.naming', { n: i + 1, t: groups.length }));
      const p = await placeName(g.lat, g.lng);
      g.name = p.name || `${g.lat.toFixed(3)}, ${g.lng.toFixed(3)}`; g.country = p.country;
    }
  }
  loading(false);
  // neighbouring stops with the same name are one visit
  const merged = [];
  for (const g of groups) {
    const last = merged[merged.length - 1];
    if (last && last.name === g.name) last.items.push(...g.items);
    else merged.push(g);
  }
  for (const s of stops) if (s.photoUrl && s.photoUrl.startsWith('blob:')) URL.revokeObjectURL(s.photoUrl);
  const fmt = d => d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB');
  stops = merged.map((g, i) => {
    const prev = merged[i - 1];
    const km = prev ? haversine([prev.lng, prev.lat], [g.lng, g.lat]) : 0;
    return { id: id(), name: g.name, lng: g.lng, lat: g.lat, mode: legMode(wiz.transport, km), note: fmt(g.when), country: g.country, _file: g.pick.file };
  });
  afterStopsChange();
  // decode the chosen photo of each stop (HEIC is converted in the browser)
  await Promise.all(stops.map(async s => {
    try { const u = await photoUrl(s._file); await new Promise(r => attachPhoto(s, u, r)); } catch (e) { /* stop keeps no photo */ }
    delete s._file;
  }));
  const year = (wiz.located[0].when || new Date()).getFullYear();
  applySettings({ aspect: '9:16', title: T('wiz.title.default', { y: year }), subtitle: tripSummary() });
  scheduleSave();
}

function applyTransport() {
  stops.forEach((s, i) => {
    if (!i) return;
    const p = stops[i - 1];
    s.mode = legMode(wiz.transport, haversine([p.lng, p.lat], [s.lng, s.lat]));
  });
  if (stops.length) afterStopsChange();
}

function tripSummary() {
  let km = 0;
  for (let i = 1; i < stops.length; i++) km += haversine([stops[i - 1].lng, stops[i - 1].lat], [stops[i].lng, stops[i].lat]);
  const places = new Set(stops.map(s => s.name)).size;
  const countries = new Set(stops.map(s => s.country).filter(Boolean)).size || 1;
  return T('wiz.sub', { km: Math.round(km).toLocaleString('en-US'), c: places, n: countries });
}

/* ---------------------------------------------------------------- page chrome */
function paintChrome() {
  $('#btn-wizard span').textContent = T('wiz.open');
  $('#btn-pro').textContent = T('pro.remove');
  const odo = $('#chk-odo'); if (odo) { odo.checked = settings.odometer; $('#lbl-odo').textContent = T('odo'); }
}

function bootWrapped() {
  buildWizard();
  // toolbar button to reopen the 3-step flow
  const b = document.createElement('button');
  b.id = 'btn-wizard'; b.className = 'tbtn';
  b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3 13.8 9.2 20 11 13.8 12.8 12 19 10.2 12.8 4 11 10.2 9.2 Z" fill="currentColor"/></svg><span></span>';
  b.onclick = () => openWizard(1);
  $('#toolbar').insertBefore(b, $('#btn-play'));
  // remove-watermark (paid) button under the watermark field
  const pro = document.createElement('button');
  pro.id = 'btn-pro'; pro.className = 'btn btn-ghost btn-block';
  pro.onclick = () => { if (WRAP.proUrl) window.open(WRAP.proUrl, '_blank', 'noopener'); else toast(T('pro.soon')); };
  $('#inp-watermark').closest('.field').after(pro);
  $('#chk-odo').onchange = e => { settings.odometer = e.target.checked; scheduleSave(); };
  paintChrome();
  if (!localStorage.getItem('triptrail:wizard-seen')) { localStorage.setItem('triptrail:wizard-seen', '1'); openWizard(1); }
}
bootWrapped();
