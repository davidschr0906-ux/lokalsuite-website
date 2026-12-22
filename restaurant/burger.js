/* Burger-Film: Eine gerenderte Kamerafahrt laeuft mit dem Scrollen mit.
   Zwischen zwei gerenderten Bildern rechnet die Grafikkarte jede Zwischenstellung aus:
   Eine Bewegungskarte sagt, wohin jeder Bildteil wandert. So gleitet der Film, statt zu springen.
   Darueber liegen Funken und Dampf, die sich auch bewegen, wenn niemand scrollt.

   <art>-a.webp enthaelt jedes vierte Bild (der Film laeuft sofort), -b.webp den Rest der Reihe nach,
   -fluss.webp die Bewegungskarte, burger-daten.js die Tabelle dazu. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const film = $('#film'), buehne = $('#buehne'), bild = $('#bild'), funken = $('#funken'), rahmen = $('#rahmen');
  if (!film) return;
  const nav = $('.nav'), grad = $('#grad'), hinweis = $('#scrollHint'), szenen = $$('.szene', film), plan = $$('#bauplan button');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const istHoch = matchMedia('(max-aspect-ratio: 1/1)');
  const DATEN = window.BURGER_FILM;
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
        }
        pos = ende;
      }
      if (done) return;
    }
  }
  function vorbereiten(art) {
    const d = DATEN[art], n = d.idx.length, erst = new Set(d.erst);
    return { ...d, art, n, pos: d.idx.map(i => i / d.von), rest: d.idx.map((_, j) => j).filter(j => !erst.has(j)), pfad: 'restaurant/' + art + '-', blobs: new Array(n), fertig: new Map(), unterwegs: new Set(), karte: null };
  }
  async function lade() {
    const nr = ++lauf;
    if (F) { F.fertig.forEach(b => b.close()); if (F.karte) F.karte.close(); }
    const ich = F = vorbereiten(istHoch.matches ? 'hoch' : 'quer');
    bild.width = ich.w; bild.height = ich.h; bild.classList.remove('da'); maler.neu(ich);
    try {
      await lies(ich.pfad + 'a.webp', ich.erst, ich, nr); if (nr !== lauf) return; wecke();
      if (navigator.connection && navigator.connection.saveData) return;
      if (maler.gleitet) fetch(ich.pfad + 'fluss.webp').then(a => a.ok ? a.blob() : Promise.reject(a.status)).then(b => createImageBitmap(b)).then(b => { if (nr === lauf) { ich.karte = b; maler.karte(b); } else b.close(); }).catch(() => {});
      await lies(ich.pfad + 'b.webp', ich.rest, ich, nr);
    } catch (e) { if (nr === lauf && !ich.blobs.some(Boolean)) film.classList.add('ohne-film'); }
  }
  function dekodiere(i) {
    const f = F;
    if (!f.blobs[i] || f.fertig.has(i) || f.unterwegs.has(i)) return;
    f.unterwegs.add(i);
    createImageBitmap(f.blobs[i]).then(b => {
      f.unterwegs.delete(i); if (f !== F) return b.close();
      f.fertig.set(i, b);
    }, () => f.unterwegs.delete(i));
  }

  /* ---------- Zeichnen ---------- */
  /* Mit WebGL: Bild A und Bild B werden entlang der Bewegung aufeinander zu geschoben und gemischt. */
  function malerWebgl() {
    const gl = bild.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096) return null;
    const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}';
    const FS = `precision highp float;varying vec2 v;uniform sampler2D A,B,K;uniform vec4 k;uniform vec2 s,h;uniform float t;
      float w(vec2 o){return (texture2D(K,k.xy+(o+clamp(v,h,1.-h))*k.zw).r*255.-128.)/100.;}
      void main(){vec2 m=vec2(w(vec2(0.)),w(vec2(1.,0.)))*s;vec3 a=texture2D(A,v-t*m).rgb,b=texture2D(B,v+(1.-t)*m).rgb,d=abs(a-b);
      float u=smoothstep(.10,.32,max(d.r,max(d.g,d.b)));gl_FragColor=vec4(mix(a,b,mix(t,smoothstep(.3,.7,t),u)),1.);}`;
    const PLAETZE = 6; let ort = {}, plaetze = [], karteTex = null, karteDa = false, f = null, tot = false, zuletzt = '';
    function aufbauen() {
      const pr = gl.createProgram();
      for (const [art, text] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(pr, s); }
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
      gl.useProgram(pr); for (const n of ['A', 'B', 'K', 'k', 's', 'h', 't']) ort[n] = gl.getUniformLocation(pr, n);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(ort.A, 0); gl.uniform1i(ort.B, 1); gl.uniform1i(ort.K, 2);
      const tex = () => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return x; };
      gl.activeTexture(gl.TEXTURE0); plaetze = Array.from({ length: PLAETZE }, () => ({ tex: tex(), nr: -1, w: 0, zeit: 0 })); karteTex = tex(); karteDa = false; return true;
    }
    if (!aufbauen()) return null;
    let uhr = 0;
    function hoch(i, muss) {                                          // Bild i auf die Grafikkarte legen
      let p = plaetze.find(p => p.nr === i); if (p) { p.zeit = ++uhr; return p; }
      const b = f.fertig.get(i); if (!b) return null;
      p = plaetze.reduce((a, c) => c.zeit < a.zeit ? c : a); if (!muss && p.zeit > uhr - 2) return null;
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, p.tex);
      if (p.w === b.width) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); p.w = b.width; }
      p.nr = i; p.zeit = ++uhr; return p;
    }
    bild.addEventListener('webglcontextlost', e => { e.preventDefault(); tot = true; });
    bild.addEventListener('webglcontextrestored', () => { tot = !aufbauen(); zuletzt = ''; if (!tot && f && f.karte) m.karte(f.karte); });
    const m = {
      gleitet: true,
      neu(x) { f = x; zuletzt = ''; karteDa = false; plaetze.forEach(p => { p.nr = -1; p.w = 0; p.zeit = 0; }); uhr = 0; if (!tot) gl.viewport(0, 0, x.w, x.h); },
      karte(b) { if (tot) return; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, karteTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, b); karteDa = true; zuletzt = ''; },
      paar: () => karteDa,
      /* zeigt die Stelle t zwischen Bild i und j; i === j zeigt ein einzelnes Bild */
      zeige(i, j, t) {
        if (tot) return false; const jetzt = i + ' ' + j + ' ' + t.toFixed(4); if (jetzt === zuletzt) return true;
        const a = hoch(i, true), b = i === j ? a : hoch(j, true); if (!a || !b) return false;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.tex);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, karteTex);
        const kx = .5 / f.spalten, ky = 1 / f.zeilen, s = i === j ? 0 : 1;
        gl.uniform4f(ort.k, (i % f.spalten) * kx * 2, Math.floor(i / f.spalten) * ky, kx, ky); gl.uniform2f(ort.s, s * (f.sx[i] || 0), s * (f.sy[i] || 0)); gl.uniform2f(ort.h, .5 / f.kachel[0], .5 / f.kachel[1]); gl.uniform1f(ort.t, s * t);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); zuletzt = jetzt; return true;
      },
      vorab(i) { if (!tot && !plaetze.some(p => p.nr === i)) hoch(i, false); }
    };
    return m;
  }
  /* Ohne WebGL: naechstliegendes Bild, wie ein Daumenkino */
  function malerEinfach() {
    const ctx = bild.getContext('2d', { alpha: false }); let f, z = -1;
    return { gleitet: false, neu(x) { f = x; z = -1; }, karte() {}, paar: () => false, vorab() {}, zeige(i) { if (i === z) return true; const b = f.fertig.get(i); if (!b) return false; ctx.drawImage(b, 0, 0, f.w, f.h); z = i; return true; } };
  }
  let maler = { gleitet: false, neu() {}, karte() {} };

  const stelleZuBild = u => { let a = 0, b = F.n - 1; while (b - a > 1) { const m = a + b >> 1; if (F.pos[m] <= u) a = m; else b = m; } return a; };
  function zeichne(u, tempo) {                                        // tempo: Filmstellen pro Sekunde
    if (!F) return;
    const f = F, i = Math.min(stelleZuBild(u), f.n - 2), t = klemm((u - f.pos[i]) / (f.pos[i + 1] - f.pos[i]), 0, 1), r = tempo < 0 ? -1 : 1;
    /* Vorausschauend dekodieren: erst was jetzt gebraucht wird, dann in Laufrichtung; bei hohem Tempo mit groesseren Schritten */
    const MAX = 5; dekodiere(i); dekodiere(i + 1);
    const bps = Math.abs(tempo) * f.n, schritt = bps > 160 ? 4 : bps > 80 ? 2 : 1, vor = r > 0 ? i + 1 : i;
    for (let d = 1; d <= 9 && f.unterwegs.size < MAX; d++) dekodiere(vor + d * r * schritt);
    if (bps < 20) for (let d = 1; d <= 3 && f.unterwegs.size < MAX; d++) dekodiere(i + (r > 0 ? 0 : 1) - d * r);
    if (!f.blobs[i] || !f.blobs[i + 1]) for (let d = 1; d < 5; d++) { if (f.blobs[i - d]) dekodiere(i - d); if (f.blobs[i + 1 + d]) dekodiere(i + 1 + d); }
    let da = false;
    if (maler.paar() && f.fertig.has(i) && f.fertig.has(i + 1)) { da = maler.zeige(i, i + 1, t); if (da) maler.vorab(vor + r); }
    else {
      let best = -1, ab = 9; f.fertig.forEach((b, j) => { const a = Math.abs(f.pos[j] - u); if (a < ab) { ab = a; best = j; } });
      if (best >= 0) da = maler.zeige(best, best, 0);
    }
    if (da && !f.da) { f.da = true; bild.classList.add('da'); }
    if (f.fertig.size > 20) [...f.fertig.keys()].sort((a, b) => Math.abs(b - i) - Math.abs(a - i)).slice(0, f.fertig.size - 18).forEach(j => { f.fertig.get(j).close(); f.fertig.delete(j); });
  }

  /* ---------- Funken und Dampf ---------- */
  const fx = funken.getContext('2d'); let B = 0, H = 0, ra = { l: 0, t: 0, w: 0, h: 0 }, ruck = false, teile = [], dampf = [], knallZeit = -1;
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
    ra = { l: rahmen.offsetLeft, t: rahmen.offsetTop, w: rahmen.offsetWidth, h: rahmen.offsetHeight };
    funken.width = B * d; funken.height = H * d; fx.setTransform(d, 0, 0, d, 0, 0);
    const n = klemm(Math.round(B * H / 26000), 16, 54); teile = [];
    for (let i = 0; i < n; i++) teile.push({ x: Math.random() * B, y: Math.random() * H, z: zufall(.25, 1), p: Math.random() * 6.3, v: zufall(14, 46) });
    dampf = Array.from({ length: 12 }, (_, i) => ({ w: i % 3, t: i / 12, x: zufall(-.5, .5), d: zufall(-1, 1), s: zufall(.7, 1.2) }));
  }
  let stoss = [];
  function knall() {
    knallZeit = performance.now(); const hoch = istHoch.matches;
    const cx = ra.l + ra.w * (hoch ? .5 : .665), cy = ra.t + ra.h * (hoch ? .61 : .88), w = ra.w * (hoch ? .42 : .24);
    /* Die Funken spritzen links und rechts unter dem Burger hervor, nicht quer ueber ihn */
    for (let i = 0; i < 96; i++) {
      const seite = i % 2 ? 1 : -1, a = zufall(.05, 1.25), v = zufall(90, 640);
      stoss.push({ x: cx + seite * w * zufall(.8, 1.02), y: cy + zufall(-16, 12), vx: seite * Math.cos(a) * v, vy: -Math.sin(a) * v, l: 1, a: zufall(.7, 1.7), z: zufall(.3, 1) });
    }
  }
  function effekte(dt, zeit, u, du) {
    fx.clearRect(0, 0, B, H);
    const hoch = istHoch.matches;
    /* Dampf steigt vom fertigen Burger auf und von den Patties, wenn die Kamera dort ist */
    const zu = Math.max(1 - weich(u / .09), weich((u - .90) / .05)), fleisch = weich((u - .50) / .06) * (1 - weich((u - .65) / .05)), stark = Math.max(zu * .8, fleisch);
    if (stark > .01) {
      const x0 = ra.l + ra.w * (hoch ? .5 : zu > fleisch ? .67 : .69), oben = hoch ? (u < .5 ? .50 : .24) : .17, y0 = ra.t + ra.h * (zu > fleisch ? oben : hoch ? .36 : .30), w = ra.w * (hoch ? .30 : .15);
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
    if (knallZeit > 0 && seit < 420) { rahmen.style.setProperty('--ruck', (Math.sin(seit * .09) * Math.exp(-seit / 90) * 9).toFixed(1) + 'px'); ruck = true; }
    else if (ruck) { rahmen.style.setProperty('--ruck', '0px'); ruck = false; }
    fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over';
  }

  /* ---------- Ablauf ---------- */
  const maus = { x: 0, y: 0, zx: 0, zy: 0 };
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !ruhig) buehne.addEventListener('pointermove', e => { maus.zx = e.clientX / innerWidth - .5; maus.zy = e.clientY / innerHeight - .5; });
  let ziel = 0, ist = -1, vorher = 0, sichtbar = true, laeuft = false, letzte = 0, tempo = 0, gescrollt = 0, scharf = false, stand = {};
  const strecke = () => film.offsetHeight - buehne.offsetHeight;
  let weg = 1, oben = 0;                                              // gemerkt, damit beim Scrollen nichts neu vermessen wird
  function vermessen() { weg = Math.max(strecke(), 1); oben = film.getBoundingClientRect().top + scrollY; }
  function messen() { const z = zuFilm(klemm((scrollY - oben) / weg, 0, 1)); if (z !== ziel) { ziel = z; gescrollt = performance.now(); } wecke(); }
  const neu = (name, wert) => stand[name] !== wert && (stand[name] = wert, true);      // schreibt nur, was sich geaendert hat
  function texte(u) {
    szenen.forEach((s, i) => { const an = u >= +s.dataset.von && u < +s.dataset.bis; if (neu('s' + i, an)) s.classList.toggle('an', an); });
    let akt = -1; plan.forEach((b, i) => { if (u >= +b.dataset.ab) akt = i; });
    if (neu('plan', akt)) plan.forEach((b, i) => { b.classList.toggle('jetzt', i === akt); b.setAttribute('aria-current', i === akt ? 'step' : 'false'); });
    const g = Math.round(20 + 230 * weich((u - .50) / .085)); if (grad && neu('grad', g)) grad.textContent = g;
    const an = u < .075; if (neu('anfang', an)) { buehne.classList.toggle('anfang', an); if (hinweis) hinweis.style.opacity = an ? 1 : 0; }
    const frei = scrollY < oben + weg + H - 140; if (neu('frei', frei)) nav.classList.toggle('frei', frei);
  }
  /* Steht das Scrollen, ruht der Film auf dem naechsten echten Bild und nicht zwischen zweien */
  function ruhestelle(jetzt) {
    if (!F || !maler.paar() || jetzt - gescrollt < 220) return ziel;
    const i = stelleZuBild(ziel); return ziel - F.pos[i] < F.pos[i + 1] - ziel ? F.pos[i] : F.pos[i + 1];
  }
  function takt(zeit) {
    if (!sichtbar || document.hidden) { laeuft = false; return; }
    const dt = klemm((zeit - letzte) / 1000 || .016, .001, .05), jetzt = performance.now(), z = ruhestelle(jetzt); letzte = zeit;
    if (ist < 0) ist = ziel;
    ist += (z - ist) * (1 - Math.exp(-dt * (z === ziel ? 9 : 5))); if (Math.abs(z - ist) < .00002) ist = z;
    const du = ist - vorher; tempo += (du / dt - tempo) * .35;
    if (ist < KNALL - .03) scharf = true; if (scharf && ist >= KNALL) { scharf = false; if (du < .2) knall(); }
    zeichne(ist, tempo); texte(ist); effekte(dt, zeit, ist, du); vorher = ist;
    if (maus.zx !== maus.x || maus.zy !== maus.y) {
      maus.x += (maus.zx - maus.x) * .06; maus.y += (maus.zy - maus.y) * .06; if (Math.abs(maus.zx - maus.x) + Math.abs(maus.zy - maus.y) < .0005) { maus.x = maus.zx; maus.y = maus.zy; }
      rahmen.style.setProperty('--mx', (-maus.x * 22).toFixed(1) + 'px'); rahmen.style.setProperty('--my', (-maus.y * 12).toFixed(1) + 'px');
    }
    requestAnimationFrame(takt);
  }
  function wecke() { if (!laeuft && !ruhig && sichtbar && !document.hidden) { laeuft = true; letzte = performance.now(); requestAnimationFrame(takt); } }

  plan.forEach(b => b.addEventListener('click', () => scrollTo({ top: oben + weg * zuWeg(+b.dataset.zu), behavior: ruhig ? 'auto' : 'smooth' })));
  $$('[data-bon]', film).forEach(b => b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('bon:dazu', { detail: b.dataset.bon }))));

  /* Ohne Bewegung: kein Mitscrollen, dafuer ein Standbild je Zutat */
  async function standbilder() {
    film.classList.add('ruhig'); szenen.forEach(s => s.classList.add('an')); if (grad) grad.textContent = 250;
    const f = vorbereiten('quer'); lauf = 1;
    try { await lies(f.pfad + 'a.webp', f.erst, f, 1); } catch (e) { return; }
    for (const s of $$('.szene[data-bild]:not([data-bild="1"])', film)) {   // der fertige Burger steht schon oben
      const b = f.blobs[f.erst.reduce((a, c) => Math.abs(f.pos[c] - s.dataset.bild) < Math.abs(f.pos[a] - s.dataset.bild) ? c : a)]; if (!b) continue;
      const c = document.createElement('canvas'), bm = await createImageBitmap(b); c.width = 900; c.height = 800; c.className = 'stand'; c.setAttribute('aria-hidden', 'true');
      c.getContext('2d').drawImage(bm, 600, 20, 990, 880, 0, 0, 900, 800); bm.close(); s.prepend(c);
    }
  }

  if (ruhig) { standbilder(); return; }
  maler = malerWebgl() || malerEinfach(); groesse(); vermessen(); messen(); lade();
  addEventListener('scroll', messen, { passive: true });
  let warte; addEventListener('resize', () => { clearTimeout(warte); warte = setTimeout(() => { if (Math.abs(buehne.clientWidth - B) > 1 || Math.abs(buehne.clientHeight - H) > 90) groesse(); vermessen(); messen(); }, 120); });
  addEventListener('load', () => { vermessen(); messen(); });
  istHoch.addEventListener('change', lade);
  document.addEventListener('visibilitychange', wecke);
  new IntersectionObserver(e => { sichtbar = e[0].isIntersecting; wecke(); if (!sichtbar) { nav.classList.remove('frei'); stand.frei = false; } }).observe(buehne);
})();
