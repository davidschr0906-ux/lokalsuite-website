/* Burger-Film: Die Bilder einer gerenderten Kamerafahrt laufen mit dem Scrollen mit.
   Darueber liegen Funken und Dampf, die sich auch bewegen, wenn niemand scrollt.

   Die Bilder stecken in drei animierten WebP-Dateien je Format. Datei 1 enthaelt jedes
   vierte Bild, 2 und 3 fuellen auf. So laeuft der Film schon, waehrend der Rest noch laedt. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const film = $('#film'), buehne = $('#buehne'), bild = $('#bild'), funken = $('#funken'), rahmen = $('#rahmen');
  if (!film) return;
  const nav = $('.nav'), grad = $('#grad'), hinweis = $('#scrollHint'), szenen = $$('.szene', film), plan = $$('#bauplan button');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const istHoch = matchMedia('(max-aspect-ratio: 1/1)');
  const FORMAT = {
    quer: { n: 144, w: 1600, h: 900, pfad: 'restaurant/film-quer-' },
    hoch: { n: 96, w: 720, h: 1280, pfad: 'restaurant/film-hoch-' }
  };
  const KNALL = .895;                                  // Filmstelle, an der der Deckel aufschlaegt
  const klemm = (v, a, b) => Math.max(a, Math.min(b, v));
  const weich = t => { t = klemm(t, 0, 1); return t * t * (3 - 2 * t); };

  /* Scrollweg -> Filmstelle. Bei den Zutaten laeuft der Film langsamer, damit man lesen kann. */
  const WEG = [[0, 0], [.05, .045], [.15, .235], [.265, .315], [.35, .425], [.46, .485], [.54, .565], [.66, .635], [.73, .705], [.82, .755], [.925, .905], [1, 1]];
  const umrechnen = (x, a, b) => {
    for (let i = 1; i < WEG.length; i++) if (x <= WEG[i][a]) {
      const p = WEG[i - 1], q = WEG[i]; return p[b] + (q[b] - p[b]) * (x - p[a]) / (q[a] - p[a]);
    }
    return WEG[WEG.length - 1][b];
  };
  const zuFilm = p => umrechnen(p, 0, 1), zuWeg = u => umrechnen(u, 1, 0);

  /* ---------- Bilder laden ---------- */
  let F = null, lauf = 0;
  function reihenfolge(n) {
    const a = [], b = [], c = [];
    for (let i = 0; i < n; i++) (i % 4 === 0 ? a : i % 4 === 2 ? b : c).push(i);
    return [a, b, c];
  }
  /* Liest die Bilder aus dem WebP, sobald sie angekommen sind, und macht aus jedem ein eigenes. */
  async function lies(url, nummern, ziel, nr) {
    const antwort = await fetch(url);
    if (!antwort.ok) throw new Error(url + ' ' + antwort.status);
    const leser = antwort.body.getReader();
    let puffer = new Uint8Array(1 << 20), voll = 0, pos = 12, k = 0;
    const u32 = o => puffer[o] | puffer[o + 1] << 8 | puffer[o + 2] << 16 | puffer[o + 3] << 24;
    for (;;) {
      const { done, value } = await leser.read();
      if (nr !== lauf) { leser.cancel(); return; }
      if (value) {
        if (voll + value.length > puffer.length) { const p = new Uint8Array(Math.max(puffer.length * 2, voll + value.length)); p.set(puffer.subarray(0, voll)); puffer = p; }
        puffer.set(value, voll); voll += value.length;
      }
      while (pos + 8 <= voll) {
        const len = u32(pos + 4), ende = pos + 8 + len + (len & 1);
        if (ende > voll) break;
        if (puffer[pos] === 65 && puffer[pos + 3] === 70) {          // "ANMF"
          const daten = puffer.slice(pos + 24, pos + 8 + len), g = daten.length + 4;
          const kopf = new Uint8Array([82, 73, 70, 70, g & 255, g >> 8 & 255, g >> 16 & 255, g >> 24 & 255, 87, 69, 66, 80]);
          ziel.blobs[nummern[k++]] = new Blob([kopf, daten], { type: 'image/webp' });
          ziel.neu = true;
        }
        pos = ende;
      }
      if (done) return;
    }
  }
  async function lade() {
    const nr = ++lauf, f = istHoch.matches ? FORMAT.hoch : FORMAT.quer;
    if (F) F.fertig.forEach(b => b.close());
    F = { ...f, blobs: new Array(f.n), fertig: new Map(), unterwegs: new Set(), neu: false, gezeigt: -1 };
    const ich = F, sparsam = navigator.connection && navigator.connection.saveData;
    bild.width = f.w; bild.height = f.h; bild.classList.remove('da');
    try {
      const teile = reihenfolge(f.n);
      for (let i = 0; i < (sparsam ? 1 : 3); i++) { await lies(f.pfad + (i + 1) + '.webp', teile[i], ich, nr); if (nr !== lauf) return; wecke(); }
    } catch (e) { if (nr === lauf && !ich.blobs.some(Boolean)) film.classList.add('ohne-film'); }
  }
  function naechstes(i) {                                             // naechstgelegenes geladenes Bild
    for (let d = 0; d < F.n; d++) { if (F.blobs[i - d]) return i - d; if (F.blobs[i + d]) return i + d; }
    return -1;
  }
  function dekodiere(i) {
    if (!F.blobs[i] || F.fertig.has(i) || F.unterwegs.has(i)) return;
    const f = F; f.unterwegs.add(i);
    createImageBitmap(f.blobs[i]).then(b => {
      f.unterwegs.delete(i); if (f !== F) return b.close();
      f.fertig.set(i, b); wecke();
    }, () => f.unterwegs.delete(i));
  }
  const ctx = bild.getContext('2d', { alpha: false });
  function zeichne(stelle, richtung) {
    if (!F) return;
    const soll = Math.round(stelle * (F.n - 1)), mitte = naechstes(soll);
    if (mitte < 0) return;
    dekodiere(mitte);
    for (let d = 1; d <= 7 && F.unterwegs.size < 5; d++) { dekodiere(soll + d * richtung); if (d < 3) dekodiere(soll - d * richtung); }
    let best = -1, ab = 1e9;
    F.fertig.forEach((b, i) => { const a = Math.abs(i - soll); if (a < ab) { ab = a; best = i; } });
    if (best >= 0 && best !== F.gezeigt) { ctx.drawImage(F.fertig.get(best), 0, 0, F.w, F.h); F.gezeigt = best; bild.classList.add('da'); }
    if (F.fertig.size > 18) [...F.fertig.keys()].sort((a, b) => Math.abs(b - soll) - Math.abs(a - soll)).slice(0, F.fertig.size - 16)
      .forEach(i => { if (i !== F.gezeigt) { F.fertig.get(i).close(); F.fertig.delete(i); } });
  }

  /* ---------- Funken und Dampf ---------- */
  const fx = funken.getContext('2d'); let B = 0, H = 0, teile = [], dampf = [], knallZeit = -1;
  const punkt = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(.18, 'rgba(255,190,90,.95)'); g.addColorStop(.42, 'rgba(255,110,30,.35)'); g.addColorStop(1, 'rgba(255,70,10,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c;
  })();
  /* Dampfschwaden: verwaschenes Rauschen, damit es nach Dampf aussieht und nicht nach Nebelscheinwerfer */
  const wolken = [3, 11, 27].map(start => {
    const n = 160, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n);
    const wert = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7 + start * 74.7) * 43758.5453; return v - Math.floor(v); };
    const r = (u, v) => { const i = Math.floor(u), j = Math.floor(v), f = weich(u - i), g = weich(v - j); return (wert(i, j) * (1 - f) + wert(i + 1, j) * f) * (1 - g) + (wert(i, j + 1) * (1 - f) + wert(i + 1, j + 1) * f) * g; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n, q = r(u * 3, v * 2.2) * 1.6; let w = 0, a = .5;
      for (let o = 0, f = 3.2; o < 4; o++, f *= 2.1, a *= .5) w += a * r(u * f + q, v * f * .6 + q);
      const rand = weich(1 - Math.hypot(u - .5, v - .5) * 2), k = (j * n + i) * 4;
      d.data[k] = 255; d.data[k + 1] = 234; d.data[k + 2] = 210; d.data[k + 3] = 255 * rand * weich((w - .42) / .34);
    }
    x.putImageData(d, 0, 0); return c;
  });
  const zufall = (a, b) => a + Math.random() * (b - a);
  function groesse() {
    B = buehne.clientWidth; H = buehne.clientHeight; const d = Math.min(devicePixelRatio || 1, 1.5);
    funken.width = B * d; funken.height = H * d; fx.setTransform(d, 0, 0, d, 0, 0);
    const n = klemm(Math.round(B * H / 26000), 16, 54); teile = [];
    for (let i = 0; i < n; i++) teile.push({ x: Math.random() * B, y: Math.random() * H, z: zufall(.25, 1), p: Math.random() * 6.3, v: zufall(14, 46) });
    dampf = Array.from({ length: 12 }, (_, i) => ({ w: i % 3, t: i / 12, x: zufall(-.5, .5), d: zufall(-1, 1), s: zufall(.7, 1.2) }));
  }
  let stoss = [];
  function knall() {
    knallZeit = performance.now(); const r = rahmen.getBoundingClientRect(), s = buehne.getBoundingClientRect(), hoch = istHoch.matches;
    const cx = r.left - s.left + r.width * (hoch ? .5 : .665), cy = r.top - s.top + r.height * (hoch ? .61 : .88), w = r.width * (hoch ? .42 : .24);
    /* Die Funken spritzen links und rechts unter dem Burger hervor, nicht quer ueber ihn */
    for (let i = 0; i < 96; i++) {
      const seite = i % 2 ? 1 : -1, a = zufall(.05, 1.25), v = zufall(90, 640);
      stoss.push({ x: cx + seite * w * zufall(.8, 1.02), y: cy + zufall(-16, 12), vx: seite * Math.cos(a) * v, vy: -Math.sin(a) * v, l: 1, a: zufall(.7, 1.7), z: zufall(.3, 1) });
    }
  }
  function effekte(dt, zeit, u, du) {
    fx.clearRect(0, 0, B, H);
    const r = rahmen.getBoundingClientRect(), s = buehne.getBoundingClientRect(), hoch = istHoch.matches;
    /* Dampf steigt vom fertigen Burger auf und von den Patties, wenn die Kamera dort ist */
    const zu = Math.max(1 - weich(u / .09), weich((u - .90) / .05)), fleisch = weich((u - .50) / .06) * (1 - weich((u - .65) / .05)), stark = Math.max(zu * .8, fleisch);
    if (stark > .01) {
      const x0 = r.left - s.left + r.width * (hoch ? .5 : zu > fleisch ? .67 : .69), oben = hoch ? (u < .5 ? .50 : .24) : .17, y0 = r.top - s.top + r.height * (zu > fleisch ? oben : hoch ? .36 : .30), w = r.width * (hoch ? .30 : .15);
      fx.globalCompositeOperation = 'screen';
      for (const d of dampf) {
        d.t += dt * .13; if (d.t > 1) { d.t -= 1; d.x = zufall(-.5, .5); d.d = zufall(-1, 1); }
        const g = w * (.55 + d.t * 1.5) * d.s, y = y0 - d.t * H * .34, x = x0 + d.x * w * 1.6 + Math.sin(d.t * 5 + d.d * 3) * w * .28 + d.d * d.t * w * .5;
        fx.globalAlpha = Math.sin(Math.PI * d.t) * .15 * stark; fx.save(); fx.translate(x, y); fx.rotate(d.d * .5 + d.t * d.d * .7); fx.drawImage(wolken[d.w], -g * .8, -g * 1.25, g * 1.6, g * 2.5); fx.restore();
      }
    }
    fx.globalCompositeOperation = 'lighter';
    const kamera = (u < .26 ? 1 : -1) * Math.abs(du) * H * 3.2 * (u > .06 && u < .78 ? 1 : 0) * Math.sign(du || 1);
    for (const t of teile) {
      t.y += (-t.v * t.z * dt) + kamera * t.z; t.x += Math.sin(zeit * .0007 + t.p) * 12 * dt * t.z + maus.x * t.z * .25;
      if (t.y < -20) { t.y = H + 10; t.x = Math.random() * B; } if (t.y > H + 30) { t.y = -10; t.x = Math.random() * B; }
      const g = 2.2 + 6.5 * t.z * t.z; fx.globalAlpha = (.35 + .35 * Math.sin(zeit * .004 * (1 + t.z) + t.p * 5)) * (.35 + .65 * t.z); fx.drawImage(punkt, t.x - g, t.y - g, g * 2, g * 2);
    }
    stoss = stoss.filter(t => t.l > 0);
    for (const t of stoss) {
      t.vy += 620 * dt; t.vx *= 1 - 1.6 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.l -= dt * t.a;
      const g = 3 + 5 * t.z, w = Math.atan2(t.vy, t.vx), lang = 1 + Math.hypot(t.vx, t.vy) / 170; fx.globalAlpha = klemm(t.l, 0, 1);
      fx.save(); fx.translate(t.x, t.y); fx.rotate(w); fx.drawImage(punkt, -g * lang, -g, g * 2 * lang, g * 2); fx.restore();
    }
    const seit = zeit - knallZeit;
    if (knallZeit > 0 && seit < 420) { const k = Math.exp(-seit / 90) * 9; buehne.style.setProperty('--ruck', (Math.sin(seit * .09) * k).toFixed(1) + 'px'); } else buehne.style.setProperty('--ruck', '0px');
    fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over';
  }

  /* ---------- Ablauf ---------- */
  const maus = { x: 0, y: 0, zx: 0, zy: 0 };
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !ruhig) buehne.addEventListener('pointermove', e => { maus.zx = e.clientX / innerWidth - .5; maus.zy = e.clientY / innerHeight - .5; });
  let ziel = 0, ist = -1, vorher = 0, sichtbar = true, laeuft = false, letzte = 0;
  const strecke = () => film.offsetHeight - buehne.offsetHeight;
  function messen() { ziel = zuFilm(klemm(-film.getBoundingClientRect().top / Math.max(strecke(), 1), 0, 1)); wecke(); }
  function texte(u) {
    szenen.forEach(s => s.classList.toggle('an', u >= +s.dataset.von && u < +s.dataset.bis));
    let akt = -1; plan.forEach((b, i) => { if (u >= +b.dataset.ab) akt = i; }); plan.forEach((b, i) => { b.classList.toggle('jetzt', i === akt); b.setAttribute('aria-current', i === akt ? 'step' : 'false'); });
    if (grad) grad.textContent = Math.round(20 + 230 * weich((u - .50) / .085));
    buehne.classList.toggle('anfang', u < .075); if (hinweis) hinweis.style.opacity = u < .075 ? 1 : 0;
    nav.classList.toggle('frei', film.getBoundingClientRect().bottom > 140);
  }
  function takt(zeit) {
    if (!sichtbar || document.hidden) { laeuft = false; return; }
    const dt = Math.min((zeit - letzte) / 1000 || .016, .05); letzte = zeit;
    if (ist < 0) ist = ziel;
    ist += (ziel - ist) * (1 - Math.exp(-dt * 7.5)); if (Math.abs(ziel - ist) < .0002) ist = ziel;
    const du = ist - vorher;
    if (vorher < KNALL && ist >= KNALL && du < .2) knall();
    zeichne(ist, du < 0 ? -1 : 1); texte(ist); effekte(dt, zeit, ist, du); vorher = ist;
    maus.x += (maus.zx - maus.x) * .06; maus.y += (maus.zy - maus.y) * .06;
    rahmen.style.setProperty('--mx', (-maus.x * 22).toFixed(1) + 'px'); rahmen.style.setProperty('--my', (-maus.y * 12).toFixed(1) + 'px');
    requestAnimationFrame(takt);
  }
  function wecke() { if (!laeuft && !ruhig && sichtbar && !document.hidden) { laeuft = true; letzte = performance.now(); requestAnimationFrame(takt); } }

  plan.forEach(b => b.addEventListener('click', () => scrollTo({ top: film.offsetTop + strecke() * zuWeg(+b.dataset.zu), behavior: ruhig ? 'auto' : 'smooth' })));
  $$('[data-bon]', film).forEach(b => b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('bon:dazu', { detail: b.dataset.bon }))));

  /* Ohne Bewegung: kein Mitscrollen, dafuer ein Standbild je Zutat */
  async function standbilder() {
    film.classList.add('ruhig'); szenen.forEach(s => s.classList.add('an')); if (grad) grad.textContent = 250;
    const f = FORMAT.quer, z = { blobs: new Array(f.n) }; lauf = 1;
    try { await lies(f.pfad + '1.webp', reihenfolge(f.n)[0], z, 1); } catch (e) { return; }
    for (const s of $$('.szene[data-bild]', film)) {
      const i = Math.round(+s.dataset.bild * (f.n - 1) / 4) * 4, b = z.blobs[i]; if (!b) continue;
      const c = document.createElement('canvas'), bm = await createImageBitmap(b); c.width = 900; c.height = 800; c.className = 'stand'; c.setAttribute('aria-hidden', 'true');
      c.getContext('2d').drawImage(bm, 600, 20, 990, 880, 0, 0, 900, 800); bm.close(); s.prepend(c);
    }
  }

  if (ruhig) { standbilder(); return; }
  groesse(); messen(); lade();
  addEventListener('scroll', messen, { passive: true });
  let warte; addEventListener('resize', () => { clearTimeout(warte); warte = setTimeout(() => { if (Math.abs(buehne.clientWidth - B) > 1 || Math.abs(buehne.clientHeight - H) > 90) groesse(); messen(); }, 120); });
  istHoch.addEventListener('change', lade);
  document.addEventListener('visibilitychange', wecke);
  new IntersectionObserver(e => { sichtbar = e[0].isIntersecting; wecke(); if (!sichtbar) nav.classList.remove('frei'); }).observe(buehne);
})();
