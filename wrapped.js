/* ============================================================================
   Wrap My Trip — "drop your album, get your travel video"
   One step: drop an album (or a folder). GPS + time are read from each photo
   (EXIF), photos are grouped into stops, the best photo of each stop is
   picked, the transport of each leg is guessed from its speed, photos with no
   GPS borrow the place of a photo taken a few hours apart. Only data that is
   really missing is asked for; then a 9:16 MP4 is rendered and downloaded.
   Photos never leave the browser; only stop coordinates are sent to
   OpenStreetMap Nominatim to get place names (and place names you type, to
   find photos that have no location).
   Loaded after app.js and uses its globals (stops, settings, attachPhoto…).
   ========================================================================== */

const WRAP = {
  groupKm: 30,          // consecutive photos closer than this are one stop
  longLegKm: 1200,      // motorbike/car legs longer than this become flights
  shortLegKm: 200,      // plane legs shorter than this become drives
  roadKm: 150,          // legs shorter than this are always by road
  planeKmh: 250,        // faster than this between two photos = a flight…
  planeMinKm: 350,      // …but only on legs at least this long
  askKm: 600,           // slower legs longer than this are ambiguous: ask
  guessHours: 3,        // a photo with no GPS taken this close to one with GPS shares its place
  maxPhotoSide: 1280,   // photos are downscaled before they go on the map
  proUrl: '',           // checkout link for removing the watermark (set when payments exist)
};

/* ---------------------------------------------------------------- i18n */
const I18N = {
  vi: {
    'wiz.title': 'Wrap My Trip — thả album, nhận video',
    'wiz.drop': 'Kéo thả album ảnh vào đây',
    'wiz.drop.hint': 'Dùng ảnh gốc từ điện thoại để giữ vị trí GPS và giờ chụp. Wrap My Trip tự đọc, tự gom điểm dừng, tự chọn phương tiện và xuất video 9:16. Ảnh chỉ xử lý trên máy bạn, không tải lên đâu cả.',
    'wiz.pick': 'Chọn ảnh', 'wiz.pickdir': 'Chọn cả thư mục',
    'wiz.reading': 'Đang đọc ảnh… {n}/{t}',
    'wiz.naming': 'Đang tìm tên địa điểm… {n}/{t}',
    'wiz.picking': 'Đang chọn ảnh đẹp nhất…',
    'wiz.found': '{p} ảnh có vị trí → {s} điểm dừng.',
    'wiz.guessed': '{n} ảnh không có GPS đã được gán theo ảnh chụp gần giờ đó.',
    'wiz.ask': 'Còn thiếu vài thông tin',
    'wiz.ask.road': 'Đi đường bộ bạn thường dùng gì?',
    'wiz.ask.legs': 'Những chặng này đi bằng gì?',
    'wiz.ask.nogps': '{n} ảnh không có vị trí. Gõ nơi chụp, hoặc để trống để bỏ qua:',
    'wiz.where': 'Chụp ở đâu? (vd: Hà Nội)',
    'wiz.nodate': 'không rõ ngày',
    'wiz.leg.plane': 'Máy bay', 'wiz.leg.road': 'Đường bộ',
    'mode.plane': 'Máy bay', 'mode.motorcycle': 'Xe máy', 'mode.car': 'Ô tô',
    'wiz.go': 'Làm video', 'wiz.preview': 'Chỉ xem trước',
    'wiz.close': 'Đóng', 'wiz.open': 'Thả album', 'fb.ask': 'Bản beta, đang làm công khai. Giúp mình cải thiện?', 'fb.btn': 'Góp ý', 'fb.later': 'Để sau',
    'wiz.title.default': 'Năm {y} của mình',
    'wiz.sub': '{c} điểm · {km} km · {n} quốc gia',
    'wiz.err.none': 'Không ảnh nào có vị trí. Hãy dùng ảnh gốc, hoặc gõ nơi chụp cho từng ảnh.',
    'wiz.err.two': 'Cần ít nhất 2 điểm dừng để làm video.',
    'pro.remove': 'Bỏ watermark',
    'pro.soon': 'Tính năng bỏ watermark sắp ra mắt.',
    'odo': 'Bộ đếm km',
  },
  en: {
    'wiz.title': 'Wrap My Trip — drop your album, get your video',
    'wiz.drop': 'Drop your photo album here',
    'wiz.drop.hint': 'Use original phone photos so their GPS and time are kept. Wrap My Trip reads them, groups stops, picks the transport and exports a 9:16 video. Photos stay on your device.',
    'wiz.pick': 'Choose photos', 'wiz.pickdir': 'Choose a folder',
    'wiz.reading': 'Reading photos… {n}/{t}',
    'wiz.naming': 'Looking up places… {n}/{t}',
    'wiz.picking': 'Picking the best photos…',
    'wiz.found': '{p} photos with location → {s} stops.',
    'wiz.guessed': '{n} photos with no GPS were placed from photos taken around the same time.',
    'wiz.ask': 'A few things are missing',
    'wiz.ask.road': 'On the road, how do you usually travel?',
    'wiz.ask.legs': 'How did you travel these legs?',
    'wiz.ask.nogps': '{n} photos have no location. Type where each was taken, or leave it empty to skip:',
    'wiz.where': 'Where? (e.g. Hanoi)',
    'wiz.nodate': 'no date',
    'wiz.leg.plane': 'Plane', 'wiz.leg.road': 'Road',
    'mode.plane': 'Plane', 'mode.motorcycle': 'Motorbike', 'mode.car': 'Car',
    'wiz.go': 'Make my video', 'wiz.preview': 'Preview only',
    'wiz.close': 'Close', 'wiz.open': 'Drop album', 'fb.ask': 'Beta, built in public. Help me improve?', 'fb.btn': 'Give feedback', 'fb.later': 'Later',
    'wiz.title.default': 'My {y} in travel',
    'wiz.sub': '{c} places · {km} km · {n} countries',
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
  let lat = null, lng = null, when = null, hasDate = false;
  try {
    const m = await exifr.parse(file, { gps: true, tiff: true, exif: true, xmp: false, icc: false, iptc: false });
    if (m) {
      if (isFinite(m.latitude) && isFinite(m.longitude) && !(m.latitude === 0 && m.longitude === 0)) { lat = m.latitude; lng = m.longitude; }
      when = m.DateTimeOriginal || m.CreateDate || m.ModifyDate || null;
    }
  } catch (e) { /* unreadable metadata: treated as no location */ }
  if (when instanceof Date && !isNaN(when)) hasDate = true;
  else when = new Date(file.lastModified || Date.now());
  return { file, lat, lng, when, hasDate };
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
    // provisional pick (largest file); pickBest() refines it. The pin goes
    // where the first photo with real GPS was taken.
    g.pick = g.items.reduce((a, b) => (b.file.size > a.file.size ? b : a));
    const anchor = g.items.find(m => !m.guessed) || g.items[0];
    g.lat = anchor.lat; g.lng = anchor.lng; g.when = g.items[0].when;
  }
  return groups;
}

let lastNominatim = 0;
async function nominatim(url) {
  const wait = lastNominatim + 1100 - Date.now();       // usage policy: max 1 request / second
  if (wait > 0) await sleep(wait);
  lastNominatim = Date.now();
  const r = await fetch(url, { headers: { 'Accept-Language': `${LANG},en` } });   // en when there's no local-language name
  return r.json();
}
async function placeName(lat, lng) {
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&namedetails=1&lat=${lat}&lon=${lng}`);
    const a = j.address || {}, nd = j.namedetails || {};
    let raw = a.city || a.town || a.village || a.municipality || a.county || a.state || j.name || '';
    // a name in a script viewers may not read (Arabic, Thai…) → its English name
    if (raw && !latin(raw)) raw = nd[`name:${LANG}`] || nd['name:en'] || nd.int_name || nd['name:fr'] || await latinName(raw, lat, lng) || raw;
    // "Tỉnh Ninh Bình" → "Ninh Bình", "Xã Thuận Hòa" → "Thuận Hòa"
    const name = raw.replace(/^(Thành phố|Tỉnh|Huyện|Thị xã|Thị trấn|Quận|Phường|Xã)\s+/i, '');
    return { name, country: a.country_code || '' };
  } catch (e) { return { name: '', country: '' }; }
}
const latin = t => /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]/.test(t);
// The Latin-script name of a place found by its local name, nearest to lat/lng.
async function latinName(local, lat, lng) {
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&namedetails=1&q=${encodeURIComponent(local)}`);
    const near = j.filter(r => haversine([lng, lat], [+r.lon, +r.lat]) < 40)
      .map(r => r.namedetails || {}).map(n => n[`name:${LANG}`] || n['name:en'] || n.int_name || n['name:fr']).filter(Boolean);
    return near[0] || '';
  } catch (e) { return ''; }
}

// A typed place: among the top matches, prefer the country the trip was in
// around that date, then any country the trip went to, then the most
// important place (a province over a village of the same name).
async function findPlace(q, hint = '') {
  try {
    const j = await nominatim(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&q=${encodeURIComponent(q)}`);
    if (!j.length) return null;
    const cc = r => (r.address || {}).country_code || '';
    const trip = new Set(wiz.groups.map(g => g.country).filter(Boolean));
    let pool = hint ? j.filter(r => cc(r) === hint) : [];
    if (!pool.length) pool = j.filter(r => trip.has(cc(r)));
    if (!pool.length) pool = j;
    const best = pool.slice().sort((a, b) => (b.importance || 0) - (a.importance || 0))[0];
    return { lat: parseFloat(best.lat), lng: parseFloat(best.lon), name: q, country: cc(best) };
  } catch (e) { return null; }
}
// country of the stop visited closest in time to a date
function countryNear(when) {
  let best = null, bd = Infinity;
  for (const g of wiz.groups) for (const m of g.items) {
    if (m.typedName) continue;
    const d = Math.abs(m.when - when); if (d < bd) { bd = d; best = g; }
  }
  return best && bd < 4 * 86400e3 ? best.country : '';
}

/* ---------------------------------------------------------------- smart guesses */
const isImage = f => /^image\//i.test(f.type) || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name);

// Photos with no GPS borrow the place of the photo with GPS taken closest in
// time, if that one is at most WRAP.guessHours away.
function guessPlaces() {
  const ok = wiz.located.filter(m => !m.guessed);
  let n = 0;
  for (const m of wiz.unplaced) {
    if (!m.hasDate || !ok.length) continue;
    let best = null, bd = Infinity;
    for (const o of ok) { const d = Math.abs(o.when - m.when); if (d < bd) { bd = d; best = o; } }
    if (best && bd <= WRAP.guessHours * 3600e3) { m.lat = best.lat; m.lng = best.lng; m.guessed = true; n++; }
  }
  wiz.located = wiz.located.concat(wiz.unplaced.filter(m => m.lat != null));
  wiz.unplaced = wiz.unplaced.filter(m => m.lat == null);
  return n;
}

// Sharp, well-exposed photos win. Scores a few of the largest files on a tiny
// decode; files the browser can't decode quickly (HEIC in Chrome) keep size order.
async function photoScore(file) {
  try {
    const bmp = await createImageBitmap(file, { resizeWidth: 160, resizeQuality: 'medium' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
    const d = g.getImageData(0, 0, c.width, c.height).data, w = c.width, h = c.height;
    const L = new Float32Array(w * h);
    let mean = 0;
    for (let i = 0; i < w * h; i++) { L[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; mean += L[i]; }
    mean /= w * h;
    let sharp = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      sharp += Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w]);
    }
    sharp /= (w - 2) * (h - 2);
    return sharp * (1 - Math.min(1, Math.abs(mean - 0.5) * 1.4));
  } catch (e) { return null; }
}
async function pickBest(g) {
  const cands = g.items.filter(m => !m.guessed).sort((a, b) => b.file.size - a.file.size).slice(0, 6);
  if (cands.length < 2) { if (cands[0]) g.pick = cands[0]; return; }
  let best = null, bs = -1;
  for (const m of cands) { const sc = await photoScore(m.file); if (sc != null && sc > bs) { bs = sc; best = m; } }
  g.pick = best || cands[0];
}

// Leg transport from distance and the time between the last photo at A and
// the first at B: 'plane', 'road', or 'ask' when it could be either.
function classifyLeg(a, b) {
  const km = haversine([a.lng, a.lat], [b.lng, b.lat]);
  const last = Math.max(...a.items.map(m => +m.when)), first = Math.min(...b.items.map(m => +m.when));
  const hours = Math.max(0.01, (first - last) / 3600e3);
  if (km < WRAP.roadKm) return { km, kind: 'road' };
  if (km > WRAP.longLegKm || (km >= WRAP.planeMinKm && km / hours > WRAP.planeKmh)) return { km, kind: 'plane' };
  if (km > WRAP.askKm) return { km, kind: 'ask' };
  return { km, kind: 'road' };
}
const legKey = (a, b) => `${a.name}|${b.name}`;
const roadMode = () => localStorage.getItem('footprint:road');

/* ---------------------------------------------------------------- wizard UI */
const wiz = { step: 'drop', located: [], unplaced: [], groups: [], legs: {}, guessedN: 0, autoDownload: false, year: new Date().getFullYear() };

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
      <section data-step="drop">
        <div id="wiz-drop" class="wiz-drop">
          <div class="wiz-drop-ic">📸</div>
          <b data-t="wiz.drop"></b>
          <p class="hint" data-t="wiz.drop.hint"></p>
          <div class="btnrow">
            <button id="wiz-pick" class="btn btn-accent" data-t="wiz.pick"></button>
            <button id="wiz-pickdir" class="btn btn-ghost" data-t="wiz.pickdir"></button>
          </div>
        </div>
        <input id="wiz-files" type="file" accept="image/*,.heic,.heif" multiple class="hidden" />
        <input id="wiz-dir" type="file" webkitdirectory multiple class="hidden" />
        <p id="wiz-status" class="wiz-status"></p>
      </section>
      <section data-step="ask">
        <h3 data-t="wiz.ask"></h3>
        <p id="wiz-ask-note" class="wiz-status"></p>
        <div id="wiz-ask-road" class="wiz-block">
          <span class="lbl" data-t="wiz.ask.road"></span>
          <div class="wiz-modes two">
            <button data-road="motorcycle"><span>🛵</span><b data-t="mode.motorcycle"></b></button>
            <button data-road="car"><span>🚗</span><b data-t="mode.car"></b></button>
          </div>
        </div>
        <div id="wiz-ask-legs" class="wiz-block"></div>
        <div id="wiz-unplaced" class="wiz-unplaced wiz-block"></div>
        <div class="btnrow">
          <button id="wiz-preview" class="btn btn-ghost" data-t="wiz.preview"></button>
          <button id="wiz-go" class="btn btn-accent" data-t="wiz.go"></button>
        </div>
      </section>
    </div>`;
  document.body.appendChild(el);

  el.querySelector('.wiz-x').onclick = closeWizard;
  el.addEventListener('click', e => { if (e.target === el) closeWizard(); });
  el.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { LANG = b.dataset.lang; localStorage.setItem('triptrail:lang', LANG); paintWizard(); });
  el.querySelectorAll('[data-road]').forEach(b => b.onclick = () => { wiz.road = b.dataset.road; paintWizard(); });
  $('#wiz-pick').onclick = () => $('#wiz-files').click();
  $('#wiz-pickdir').onclick = () => $('#wiz-dir').click();
  const onPick = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importAlbum(fs); };
  $('#wiz-files').onchange = onPick;
  $('#wiz-dir').onchange = onPick;
  $('#wiz-go').onclick = () => finishAsk(true);
  $('#wiz-preview').onclick = () => finishAsk(false);

  // drop photos or whole folders anywhere on the page
  const dz = $('#wiz-drop');
  document.addEventListener('dragover', e => { if ([...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); dz.classList.add('over'); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) dz.classList.remove('over'); });
  document.addEventListener('drop', async e => {
    if (!e.dataTransfer || !e.dataTransfer.items) return;
    e.preventDefault(); dz.classList.remove('over');
    const files = await droppedFiles(e.dataTransfer.items);
    if (files.length) { openWizard('drop'); importAlbum(files); }
  });
}

// Files from a drop, walking into dropped folders.
async function droppedFiles(items) {
  const out = [], entries = [...items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const walk = async en => {
    if (en.isFile) { out.push(await new Promise((r, j) => en.file(r, j))); return; }
    const rd = en.createReader();
    for (;;) {
      const batch = await new Promise((r, j) => rd.readEntries(r, j));
      if (!batch.length) break;
      for (const c of batch) await walk(c);
    }
  };
  for (const en of entries) { try { await walk(en); } catch (e) { /* unreadable entry */ } }
  return out;
}

function paintWizard() {
  const el = $('#wizard');
  $('#wiz-h').textContent = T('wiz.title');
  el.querySelectorAll('[data-t]').forEach(n => n.textContent = T(n.dataset.t));
  el.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === LANG));
  el.querySelectorAll('[data-road]').forEach(b => b.classList.toggle('on', b.dataset.road === wiz.road));
  el.querySelectorAll('section[data-step]').forEach(s => s.classList.toggle('hidden', s.dataset.step !== wiz.step));
  el.querySelectorAll('.wiz-unplaced input[type=text]').forEach(i => i.placeholder = T('wiz.where'));
  paintChrome();
}

function openWizard(step = 'drop') { wiz.step = step; paintWizard(); $('#wizard').classList.remove('hidden'); }
function closeWizard() { $('#wizard').classList.add('hidden'); }

/* ---------------------------------------------------------------- album import */
async function importAlbum(all) {
  const files = all.filter(isImage);
  const status = $('#wiz-status');
  wiz.step = 'drop'; paintWizard();
  wiz.legs = {};
  const metas = [];
  for (let i = 0; i < files.length; i++) {
    status.textContent = T('wiz.reading', { n: i + 1, t: files.length });
    metas.push(await readMeta(files[i]));
  }
  wiz.located = metas.filter(m => m.lat != null);
  wiz.unplaced = metas.filter(m => m.lat == null);
  wiz.guessedN = guessPlaces();
  if (!wiz.located.length) { status.textContent = T('wiz.err.none'); renderAsk(); return; }
  await groupAndName();
  status.textContent = T('wiz.found', { p: wiz.located.length, s: wiz.groups.length });
  if (needsAsking()) renderAsk();
  else await makeVideo(true);
}

// Groups → named stops; neighbouring stops with the same name are one visit.
async function groupAndName() {
  const groups = groupIntoStops(wiz.located);
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const typed = g.items.find(m => m.typedName);
    if (typed && g.items.every(m => m.typedName || m.guessed)) { g.name = typed.typedName; g.country = typed.country || ''; continue; }
    loading(true, T('wiz.naming', { n: i + 1, t: groups.length }));
    const p = await placeName(g.lat, g.lng);
    g.name = p.name || `${g.lat.toFixed(3)}, ${g.lng.toFixed(3)}`; g.country = p.country;
  }
  loading(false);
  const merged = [];
  for (const g of groups) {
    const last = merged[merged.length - 1];
    if (last && last.name === g.name) last.items.push(...g.items);
    else merged.push(g);
  }
  wiz.groups = merged;
  // the year most stops fall in (a trip may start on 31 December)
  const ys = {}; for (const g of merged) { const y = (g.when || new Date()).getFullYear(); ys[y] = (ys[y] || 0) + 1; }
  wiz.year = +Object.keys(ys).sort((a, b) => ys[b] - ys[a])[0];
}

function needsAsking() {
  const kinds = wiz.groups.slice(1).map((g, i) => classifyLeg(wiz.groups[i], g).kind);
  const ambiguous = wiz.groups.slice(1).some((g, i) => classifyLeg(wiz.groups[i], g).kind === 'ask' && !(legKey(wiz.groups[i], g) in wiz.legs));
  const needRoad = !roadMode() && kinds.some(k => k !== 'plane');
  return wiz.unplaced.length > 0 || ambiguous || needRoad;
}

function renderAsk() {
  wiz.road = wiz.road || roadMode() || 'motorcycle';
  const kinds = wiz.groups.slice(1).map((g, i) => classifyLeg(wiz.groups[i], g));
  $('#wiz-ask-note').textContent = wiz.guessedN ? T('wiz.guessed', { n: wiz.guessedN }) : '';
  $('#wiz-ask-road').classList.toggle('hidden', !!roadMode() || !kinds.some(k => k.kind !== 'plane'));

  // ambiguous legs
  const lb = $('#wiz-ask-legs'); lb.innerHTML = '';
  const amb = wiz.groups.slice(1).map((g, i) => ({ a: wiz.groups[i], b: g, c: kinds[i] })).filter(x => x.c.kind === 'ask');
  if (amb.length) {
    const h = document.createElement('span'); h.className = 'lbl'; h.textContent = T('wiz.ask.legs'); lb.appendChild(h);
    for (const { a, b, c } of amb) {
      const row = document.createElement('div'); row.className = 'wiz-leg';
      const k = legKey(a, b);
      const sel = document.createElement('select'); sel.dataset.leg = k;
      sel.innerHTML = `<option value="plane">${T('wiz.leg.plane')}</option><option value="road">${T('wiz.leg.road')}</option>`;
      sel.value = wiz.legs[k] || 'plane';
      const t = document.createElement('span'); t.textContent = `${a.name} → ${b.name} · ${Math.round(c.km).toLocaleString('en-US')} km`;
      row.append(t, sel); lb.appendChild(row);
    }
  }

  // photos with no place
  const box = $('#wiz-unplaced'); box.innerHTML = '';
  if (wiz.unplaced.length) {
    const p = document.createElement('p'); p.className = 'hint';
    p.textContent = T('wiz.ask.nogps', { n: wiz.unplaced.length });
    box.appendChild(p);
    wiz.unplaced.forEach((m, i) => {
      const row = document.createElement('div'); row.className = 'wiz-row';
      const th = document.createElement('img'); th.alt = ''; th.title = m.file.name;
      photoUrl(m.file).then(u => { th.src = u; m.thumb = u; }).catch(() => {});
      let d;
      if (m.hasDate) { d = document.createElement('span'); d.className = 'wiz-date'; d.textContent = m.when.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB'); }
      else { d = document.createElement('input'); d.type = 'date'; d.className = 'wiz-dateinp'; d.dataset.i = i; d.title = T('wiz.nodate'); }
      const inp = document.createElement('input'); inp.type = 'text'; inp.dataset.i = i; inp.placeholder = T('wiz.where');
      row.append(th, d, inp); box.appendChild(row);
    });
  }
  box.classList.toggle('hidden', !wiz.unplaced.length);
  openWizard('ask');
}

async function finishAsk(record) {
  // remember the road choice; read leg answers
  if (!$('#wiz-ask-road').classList.contains('hidden')) localStorage.setItem('footprint:road', wiz.road);
  document.querySelectorAll('#wiz-ask-legs select').forEach(s => { wiz.legs[s.dataset.leg] = s.value; });
  // geocode typed places (+ typed dates)
  const inputs = [...document.querySelectorAll('.wiz-unplaced input[type=text]')].filter(i => i.value.trim());
  let n = 0;
  for (const inp of inputs) {
    loading(true, T('wiz.naming', { n: ++n, t: inputs.length }));
    const m = wiz.unplaced[+inp.dataset.i];
    const di = document.querySelector(`.wiz-dateinp[data-i="${inp.dataset.i}"]`);
    if (di && di.value) { m.when = new Date(di.value + 'T12:00'); m.hasDate = true; }
    const p = await findPlace(inp.value.trim(), m.hasDate ? countryNear(m.when) : '');
    if (p) { m.lat = p.lat; m.lng = p.lng; m.typedName = inp.value.trim(); m.country = p.country; }
    else inp.classList.add('bad');
  }
  loading(false);
  if (inputs.some(i => i.classList.contains('bad'))) return;   // fix the place names it couldn't find
  wiz.located = wiz.located.concat(wiz.unplaced.filter(m => m.lat != null));
  wiz.unplaced = [];
  if (!wiz.located.length) { $('#wiz-ask-note').textContent = T('wiz.err.none'); return; }
  if (inputs.length) await groupAndName();
  await makeVideo(record);
}

// Stops from the groups, best photo each, then render (and download) or preview.
async function makeVideo(record) {
  if (wiz.groups.length < 2) { openWizard(wiz.step); $('#wiz-status').textContent = T('wiz.err.two'); $('#wiz-ask-note').textContent = T('wiz.err.two'); return; }
  loading(true, T('wiz.picking'));
  for (const g of wiz.groups) await pickBest(g);
  const road = roadMode() || wiz.road || 'motorcycle';
  const fmt = d => d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB');
  for (const s of stops) if (s.photoUrl && s.photoUrl.startsWith('blob:')) URL.revokeObjectURL(s.photoUrl);
  stops = wiz.groups.map((g, i) => {
    let mode = road;
    if (i) {
      const a = wiz.groups[i - 1], c = classifyLeg(a, g);
      const kind = c.kind === 'ask' ? (wiz.legs[legKey(a, g)] || 'plane') : c.kind;
      mode = kind === 'plane' ? 'plane' : road;
    }
    return { id: id(), name: g.name, lng: g.lng, lat: g.lat, mode, note: fmt(g.when), country: g.country, _file: g.pick.file };
  });
  afterStopsChange();
  await Promise.all(stops.map(async s => {
    try { const u = await photoUrl(s._file); await new Promise(r => attachPhoto(s, u, r)); } catch (e) { /* stop keeps no photo */ }
    delete s._file;
  }));
  loading(false);
  // more stops → faster pace, so a full year stays short enough for TikTok/Reels
  try { await precomputeLegs(); } catch (e) { /* summary falls back to straight lines */ }
  applySettings({ aspect: '9:16', style: 'sketch', globe: true, odometer: true, pace: clamp(stops.length / 8, 1, 2.2), title: T('wiz.title.default', { y: wiz.year }), subtitle: tripSummary() });
  settings.maxSec = Math.min(59, 20 + stops.length * 0.6);   // ~40 s for 35 stops; short enough for Reels
  settings.photoMs = 700;   // each photo stays readable
  scheduleSave();
  closeWizard();
  // no music by default
  if ($('#music').getAttribute('src')) $('#btn-music-clear').click();
  if (record) { wiz.autoDownload = true; $('#btn-download').classList.add('hidden'); }
  await sleep(400);
  play(record);
}

// download the finished video straight away when the flow started it
const _publishVideo = publishVideo;
publishVideo = function (blob, ext) {
  _publishVideo(blob, ext);
  const a = $('#btn-download');
  a.download = `WrapMyTrip-${wiz.year}.${ext}`;
  if (wiz.autoDownload) { wiz.autoDownload = false; a.click(); }
  askFeedback();
};

/* ------------------------------------------------- beta: feedback (build in public) */
// Paste a Tally / Google Form link here to use it instead; empty hides every feedback button.
const FEEDBACK_URL = 'https://github.com/hana-ng/wrapmytrip/issues/new';
function askFeedback() {
  if (!FEEDBACK_URL || document.querySelector('.fb-toast')) return;
  const t = document.createElement('div');
  t.className = 'fb-toast';
  t.innerHTML = `<span></span><a target="_blank" rel="noopener"></a><button type="button"></button>`;
  t.querySelector('span').textContent = T('fb.ask');
  const a = t.querySelector('a'); a.href = FEEDBACK_URL; a.textContent = T('fb.btn');
  const b = t.querySelector('button'); b.textContent = T('fb.later');
  a.onclick = b.onclick = () => t.remove();
  document.body.appendChild(t);
}
function paintFeedbackLink() {
  const f = document.querySelector('#lnk-feedback'); if (!f) return;
  if (FEEDBACK_URL) { f.href = FEEDBACK_URL; f.hidden = false; } else f.hidden = true;
}

function tripSummary() {
  // same distance as the on-screen km counter: the routed legs, not straight lines
  const legs = (anim.legs || []).filter(l => l.path);
  let km = legs.length ? legs.reduce((a, l) => a + (l.km ?? l.dist), 0) : 0;
  if (!legs.length) for (let i = 1; i < stops.length; i++) km += haversine([stops[i - 1].lng, stops[i - 1].lat], [stops[i].lng, stops[i].lat]);
  const real = stops.filter(s => !s.future);
  const places = new Set(real.map(s => s.name)).size;
  const countries = new Set(real.map(s => s.country).filter(Boolean)).size || 1;
  return T('wiz.sub', { km: Math.round(km).toLocaleString(LANG === 'vi' ? 'vi-VN' : 'en-US'), c: places, n: countries });
}

/* ---------------------------------------------------------------- page chrome */
function paintChrome() {
  $('#btn-wizard span').textContent = T('wiz.open');
  paintFeedbackLink();
  $('#btn-pro').textContent = T('pro.remove');
  const odo = $('#chk-odo'); if (odo) { odo.checked = settings.odometer; $('#lbl-odo').textContent = T('odo'); }
}

function bootWrapped() {
  buildWizard();
  // toolbar button to reopen the 3-step flow
  const b = document.createElement('button');
  b.id = 'btn-wizard'; b.className = 'tbtn';
  b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3 13.8 9.2 20 11 13.8 12.8 12 19 10.2 12.8 4 11 10.2 9.2 Z" fill="currentColor"/></svg><span></span>';
  b.onclick = () => openWizard('drop');
  $('#toolbar').insertBefore(b, $('#btn-play'));
  // remove-watermark (paid) button under the watermark field
  const pro = document.createElement('button');
  pro.id = 'btn-pro'; pro.className = 'btn btn-ghost btn-block';
  pro.onclick = () => { if (WRAP.proUrl) window.open(WRAP.proUrl, '_blank', 'noopener'); else toast(T('pro.soon')); };
  $('#inp-watermark').closest('.field').after(pro);
  $('#chk-odo').onchange = e => { settings.odometer = e.target.checked; scheduleSave(); };
  paintChrome();
  if (!localStorage.getItem('triptrail:wizard-seen')) { localStorage.setItem('triptrail:wizard-seen', '1'); openWizard('drop'); }
}
bootWrapped();
