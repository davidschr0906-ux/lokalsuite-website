/* stadt.js: die 3D-Stadt auf der Startseite von lokalsuite.de
   Reines WebGL2, keine Bibliothek, nichts wird von fremden Servern geladen.
   Aufruf:  const s = Stadt.bauen(canvas, { bild: 'demo-elektro.webp' });
            s.groesse(breite, hoehe, dpr);  s.zeichne({ p, morgen, t, mx, my });
   p läuft von 0 (Blick über die Stadt) bis 1 (im Schaufenster), morgen von 0 (Nacht) bis 1 (Sonnenaufgang). */
(() => {
'use strict';
const { sin, cos, abs, min, max, floor, hypot, PI, sqrt, tan, atan, atan2, exp } = Math;
const TAU = PI * 2;
const klemm = (v, a = 0, b = 1) => min(b, max(a, v));
const misch = (a, b, t) => a + (b - a) * t;
const weich = (a, b, v) => { const t = klemm((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const zufall = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const farbe = h => [1, 3, 5].map(i => Math.pow(parseInt(h.substr(i, 2), 16) / 255, 2.2));

/* ---------- Gelände: Fluss im Süden, Altstadt steigt nach Norden leicht an ---------- */
const FB = 11, WASSER = -1.15;                         // halbe Flussbreite, Wasserspiegel
const fluss = x => 88 + 7 * sin(x * .018 + .6);
function boden(x, z) {
  const n = fluss(x) - z;
  let h = n > 0 ? weich(45, 190, n) * 13 : weich(26, 170, -n) * 9;
  const r = hypot(x, z - 10);
  return h + weich(165, 460, r) * 30 * (.62 + .38 * sin(x * .011 + 1) * cos(z * .009));
}

/* ---------- Wichtige Orte ---------- */
const BETRIEB = { x: 22, z: 63.6, w: 13, d: 11 };      // Ihr Betrieb, Front nach Süden zum Fluss
BETRIEB.front = BETRIEB.z + BETRIEB.d / 2;
const FENSTER = { x: BETRIEB.x - 1.7, y: 1.86, b: 4.9, h: 3.0625, z: BETRIEB.front + .06 };   // Schaufenster 16:10
const KUNDE = { x: -46, w: 9.4, d: 10 };
KUNDE.z = fluss(KUNDE.x) - 16.5 - 4.6 - KUNDE.d / 2;
const MITBEWERBER = { quer: [[6, -34], [42, -10], [2, 44]], hoch: [[-8, -10], [22, 8], [1, 46]] };   // liegen im Bild neben bzw. unter dem Text

/* ---------- Straßen ---------- */
const ufer = []; for (let x = -160; x <= 160; x += 8) ufer.push([x, fluss(x) - 16.5]);
const STRASSEN = [
  { p: ufer, b: 4 },
  { p: [[-170, 24], [-92, 14], [-50, 6], [-24, 1]], b: 3.8 },
  { p: [[24, -2], [60, -8], [100, -6], [170, -16]], b: 3.8 },
  { p: [[-2, -13], [-6, -46], [3, -82], [-4, -132]], b: 3.4 },
  { p: [[9, 13], [7, 36], [-5, 58], [-10, 74], [-14, 91], [-17, 118], [-34, 170]], b: 3.5 },
  { p: [[-60, 8], [-67, 38], [-62, 66]], b: 3 },
  { p: [[57, -7], [63, 24], [58, 54], [61, 76]], b: 3 },
  { p: [[-50, 5], [-60, -30], [-42, -64], [-6, -72]], b: 3 },
  { p: [[61, -8], [66, -44], [38, -78], [2, -84]], b: 3 },
  { p: [[-100, 15], [-108, -30], [-80, -72], [-44, -66]], b: 3 },
  { p: [[104, -6], [110, 28], [96, 70]], b: 3 },
  { p: [[7, 35], [34, 33], [62, 30]], b: 2.6 },
  { p: [[6, 38], [-30, 36], [-66, 38]], b: 2.6 },
  { p: [[66, -44], [104, -48], [112, -8]], b: 2.8 },
  { p: [[-17, 118], [40, 124], [110, 112]], b: 2.8 },
  { p: [[-17, 118], [-70, 124], [-140, 130]], b: 2.8 }
];
function glatt(p, schritt = 2) {                       // Catmull-Rom, gleichmäßig abgetastet
  const o = [], g = i => p[klemm(i, 0, p.length - 1)];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], n = max(2, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / schritt));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  o.push(p[p.length - 1]);
  return o;
}
const laengen = p => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return l; };
function punktBei(p, l, s) {
  let i = 1; while (i < l.length - 1 && l[i] < s) i++;
  const t = klemm((s - l[i - 1]) / (l[i] - l[i - 1] || 1)), a = p[i - 1], b = p[i];
  return [misch(a[0], b[0], t), misch(a[1], b[1], t), atan2(b[0] - a[0], b[1] - a[1])];
}
STRASSEN.forEach(s => { s.g = glatt(s.p); s.l = laengen(s.g); });

/* ---------- Netz-Baukasten: alle Häuser landen in einem einzigen Puffer ---------- */
const PUTZ = 1, FACHWERK = 2, DACH = 3, STEIN = 4, LAUB = 5, LICHT = 6, GLAS = 7, GAUBE = 8, UHR = 9, SCHILD = 10, GLATT = 0;
class Netz {
  constructor() { this.v = []; this.i = []; this.n = 0; this.ort(0, 0, 0, 0); }
  ort(x, y, z, r) { this.o = [x, y, z, cos(r), sin(r)]; return this; }
  w(p) { const [x, y, z, c, s] = this.o; return [x + c * p[0] + s * p[2], y + p[1], z - s * p[0] + c * p[2]]; }
  flaeche(pkt, uv, dim, col, art, saat = 0, gr = 0) {   // konvexes Vieleck, gegen den Uhrzeigersinn
    const q = pkt.map(p => this.w(p));
    const a = q[0], b = q[1], c = q[2];
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = hypot(...n) || 1; n = n.map(k => k / l);
    q.forEach((p, k) => this.v.push(...p, ...n, uv[k][0], uv[k][1], ...dim, ...col, art, saat, gr));
    for (let k = 1; k < q.length - 1; k++) this.i.push(this.n, this.n + k, this.n + k + 1);
    this.n += q.length;
  }
  kasten(x, y, z, b, h, t, col, art = GLATT, saat = 0, gr = 0, ohneBoden = true) {
    const X = b / 2, Z = t / 2, D = [b, h, 0], E = [t, h, 0];
    const u = (w, hh) => [[0, 0], [w, 0], [w, hh], [0, hh]];
    this.flaeche([[x - X, y, z + Z], [x + X, y, z + Z], [x + X, y + h, z + Z], [x - X, y + h, z + Z]], u(b, h), D, col, art, saat, gr);
    this.flaeche([[x + X, y, z - Z], [x - X, y, z - Z], [x - X, y + h, z - Z], [x + X, y + h, z - Z]], u(b, h), D, col, art, saat, gr);
    this.flaeche([[x + X, y, z + Z], [x + X, y, z - Z], [x + X, y + h, z - Z], [x + X, y + h, z + Z]], u(t, h), E, col, art, saat, gr);
    this.flaeche([[x - X, y, z - Z], [x - X, y, z + Z], [x - X, y + h, z + Z], [x - X, y + h, z - Z]], u(t, h), E, col, art, saat, gr);
    this.flaeche([[x - X, y + h, z + Z], [x + X, y + h, z + Z], [x + X, y + h, z - Z], [x - X, y + h, z - Z]], u(0, 0), [0, 0, 0], col, art === STEIN || art === LICHT ? art : GLATT, saat, gr);
    if (!ohneBoden) this.flaeche([[x - X, y, z - Z], [x + X, y, z - Z], [x + X, y, z + Z], [x - X, y, z + Z]], u(0, 0), [0, 0, 0], col, GLATT, saat, gr);
  }
  spitze(x, y, z, r0, r1, h, n, col, art = DACH, dreh = PI / 4, saat = 0) {   // Pyramide, Kegel, Achteck
    for (let k = 0; k < n; k++) {
      const a = dreh + k / n * TAU, b = dreh + (k + 1) / n * TAU, s = hypot(h, r0 - r1), w = 2 * r0 * sin(PI / n);
      const A = [x + sin(a) * r0, y, z + cos(a) * r0], B = [x + sin(b) * r0, y, z + cos(b) * r0], C = [x + sin(b) * r1, y + h, z + cos(b) * r1], D = [x + sin(a) * r1, y + h, z + cos(a) * r1];
      if (r1 < .01) this.flaeche([A, B, C], [[0, 0], [w, 0], [w / 2, s]], [w, s, 0], col, art, saat);
      else this.flaeche([A, B, C, D], [[0, 0], [w, 0], [w, s], [0, s]], [w, s, 0], col, art, saat);
    }
  }
  fertig() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
const SCHRITT = 17;                                     // Zahlen je Eckpunkt: pos3 nor3 uv2 dim3 col3 art saat gruppe

const WAENDE = ['#d2b987', '#e0cda4', '#c79f5f', '#d79a5e', '#a9b39a', '#c98667', '#dccfb2', '#bd9f74', '#cf8d55', '#b46a4d'].map(farbe);
const DAECHER = ['#8d4632', '#7b3a29', '#9a5338', '#6c382b', '#a55b3c', '#5f3831', '#87503c'].map(farbe);
const HOLZ = farbe('#3b2a20'), STEINF = farbe('#b9a88a'), SCHIEFER = farbe('#4d4c4e'), KUPFER = farbe('#6d8f7c'), DUNKEL = farbe('#23262e');

/* Haus mit Satteldach, First entlang der lokalen z-Achse */
function haus(m, o) {
  const { w, d, E, RH, wand, dach, art, saat, gr = 0, vorn = '+z' } = o, X = w / 2, Z = d / 2, U = -2.2;
  const f = s => vorn === s ? .5 : 0;
  const giebel = (z, s, a) => m.flaeche([[-X * s, U, z], [X * s, U, z], [X * s, E, z], [0, E + RH, z], [-X * s, E, z]], [[0, U], [w, U], [w, E], [w / 2, E + RH], [0, E]], [w, E, RH], wand, a, saat, gr);
  giebel(Z, 1, art + f('+z')); giebel(-Z, -1, art + f('-z'));
  const seite = (s, a) => m.flaeche([[X * s, U, Z * s], [X * s, U, -Z * s], [X * s, E, -Z * s], [X * s, E, Z * s]], [[0, U], [d, U], [d, E], [0, E]], [d, E, 0], wand, a, saat + .137, gr);
  seite(1, art + f('+x')); seite(-1, art + f('-x'));
  const ue = .5, g = .35, k = RH / X, L = hypot(X + ue, (X + ue) * k), y0 = E - ue * k, y1 = E + RH, s0 = .24, ZZ = Z + g, T = d + 2 * g;
  for (const s of [1, -1]) {
    m.flaeche(s > 0 ? [[X + ue, y0 + s0, ZZ], [X + ue, y0 + s0, -ZZ], [0, y1 + s0, -ZZ], [0, y1 + s0, ZZ]] : [[-X - ue, y0 + s0, -ZZ], [-X - ue, y0 + s0, ZZ], [0, y1 + s0, ZZ], [0, y1 + s0, -ZZ]], [[0, 0], [T, 0], [T, L], [0, L]], [T, L, 0], dach, DACH, saat + s, gr);
    m.flaeche(s > 0 ? [[X + ue, y0, ZZ], [X + ue, y0, -ZZ], [X + ue, y0 + s0, -ZZ], [X + ue, y0 + s0, ZZ]] : [[-X - ue, y0, -ZZ], [-X - ue, y0, ZZ], [-X - ue, y0 + s0, ZZ], [-X - ue, y0 + s0, -ZZ]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], HOLZ, GLATT, 0, gr);
    for (const z of [1, -1]) {                          // Ortgang
      const p = [[s * (X + ue), y0, z * ZZ], [s * (X + ue), y0 + s0, z * ZZ], [0, y1 + s0, z * ZZ], [0, y1, z * ZZ]];
      m.flaeche(s * z > 0 ? p : p.slice().reverse(), [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], HOLZ, GLATT, 0, gr);
    }
    // Unterseite des Überstands
    const q = [[s * (X + ue), y0, ZZ], [s * (X + ue), y0, -ZZ], [0, y1, -ZZ], [0, y1, ZZ]];
    m.flaeche(s > 0 ? q.reverse() : q, [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], HOLZ, GLATT, 0, gr);
  }
}
function gaube(m, x, y, z, s, wand, dach, saat, gr) {   // kleine Dachgaube auf der Dachseite s (±x)
  const b = .85, h = 1.35, t = 2.2, X = x;
  const P = (a, yy, zz) => [X + s * a, yy, zz];
  const vorn = [P(0, y, z + b * s), P(0, y, z - b * s), P(0, y + h, z - b * s), P(0, y + h, z + b * s)];
  m.flaeche(vorn, [[0, 0], [b * 2, 0], [b * 2, h], [0, h]], [b * 2, h, 0], wand, GAUBE, saat, gr);
  for (const q of [1, -1]) {
    const p = [P(0, y, z + b * q), P(-t, y + h, z + b * q), P(0, y + h, z + b * q)];
    m.flaeche(q * s > 0 ? [p[0], p[2], p[1]] : p, [[0, 0], [0, 0], [0, 0]], [0, 0, 0], wand, GLATT, saat, gr);
    const r = [P(.25, y + h - .05, z + (b + .2) * q), P(-t - 1, y + h - .05, z + (b + .2) * q), P(-t - 1, y + h + .62, z), P(.25, y + h + .62, z)];
    m.flaeche(q * s > 0 ? r : r.slice().reverse(), [[0, 0], [3, 0], [3, 1], [0, 1]], [3, 1, 0], dach, DACH, saat, gr);
  }
  m.flaeche([P(.02, y + h, z + b * s), P(.02, y + h, z - b * s), P(.02, y + h + .6, z)], [[0, 0], [0, 0], [0, 0]], [0, 0, 0], wand, GLATT, saat, gr);
}

/* ---------- Stadt planen ---------- */
function planen() {
  const r = zufall(20), belegt = [], haeuser = [];
  const ecken = (h, g = 0) => { const c = cos(h.r), s = sin(h.r), X = h.w / 2 + g, Z = h.d / 2 + g; return [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([a, b]) => [h.x + c * a + s * b, h.z - s * a + c * b]); };
  const trennt = (A, B) => { for (const P of [A, B]) for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4], nx = b[1] - a[1], nz = a[0] - b[0]; const pr = Q => { const v = Q.map(q => q[0] * nx + q[1] * nz); return [min(...v), max(...v)]; }; const [a0, a1] = pr(A), [b0, b1] = pr(B); if (a1 <= b0 || b1 <= a0) return true; } return false; };
  const sperre = (x, z, w, d, rr = 0) => belegt.push(ecken({ x, z, w, d, r: rr }));
  sperre(0, 0, 54, 27);                                 // Marktplatz
  sperre(-33, -30, 23, 44); sperre(36, -31, 42, 23, .55);   // Kirchen
  sperre(BETRIEB.x + 1.5, BETRIEB.z + 2, BETRIEB.w + 9, BETRIEB.d + 5);
  sperre(KUNDE.x, KUNDE.z, KUNDE.w + .4, KUNDE.d);
  sperre(-92, 14, 13, 13, .1);                          // Stadttor
  const frei = h => {
    const e = ecken(h, -.12);
    if (belegt.some(b => !trennt(e, b))) return false;
    for (const [x, z] of ecken(h, .3).concat([[h.x, h.z]])) {
      const n = fluss(x) - z; if (abs(n) < FB + 2.5) return false;
    }
    const R = hypot(h.w, h.d) / 2;
    for (const s of STRASSEN) for (const q of s.g) if (abs(q[0] - h.x) < R + s.b && abs(q[1] - h.z) < R + s.b) {
      const c = cos(h.r), sn = sin(h.r), dx = q[0] - h.x, dz = q[1] - h.z, lx = abs(c * dx - sn * dz), lz = abs(sn * dx + c * dz);
      if (hypot(max(0, lx - h.w / 2), max(0, lz - h.d / 2)) < s.b + .5) return false;
    }
    return true;
  };
  STRASSEN.forEach((s, si) => {
    const L = s.l[s.l.length - 1], rand = si >= 14;
    for (const seite of [1, -1]) {
      let q = 3 + r() * 3;
      while (q < L - 3) {
        const w = 7 + r() * 4.4, d = 8.5 + r() * 4, [x, z, a] = punktBei(s.g, s.l, q + w / 2);
        const nx = cos(a) * seite, nz = -sin(a) * seite;
        const ab = s.b + .9 + d / 2 + (rand ? 3 + r() * 6 : r() * .5);
        const h = { x: x + nx * ab, z: z + nz * ab, w, d, r: atan2(-nx, -nz) };
        const weit = hypot(h.x, h.z);
        const dicht = rand ? .4 : weit > 130 ? .42 : weit > 105 ? .75 : 1;
        // Blickachsen der Kamera am Südufer freihalten
        const sicht = h.z > fluss(h.x) && h.x > -150 && h.x < 66;
        if (!sicht && r() < dicht && frei(h)) { belegt.push(ecken(h)); haeuser.push(h); q += w + (weit > 100 ? r() * 6 : r() < .16 ? 2 + r() * 2 : .12); }
        else q += 2.2;
      }
    }
  });
  // zweite Reihe: Hinterhäuser füllen die Lücken
  for (let k = 0; k < 900; k++) {
    const x = (r() - .5) * 220, z = -96 + r() * 160; if (hypot(x, z) > 112) continue;
    const h = { x, z, w: 6.5 + r() * 3.5, d: 7 + r() * 4, r: floor(r() * 4) * PI / 2 + (r() - .5) * .5, hinten: 1 };
    if (z < fluss(x) - 24 && frei(h) && !belegt.some(b => !trennt(ecken(h, 1.4), b))) { belegt.push(ecken(h)); haeuser.push(h); }
  }
  return { haeuser, ecken, belegt };
}

function kugel() {                                      // Ikosaeder, einmal unterteilt, für Baumkronen
  const t = (1 + sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(p => { const l = hypot(...p); return p.map(k => k / l); });
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const n = [], m = (a, b) => { const p = v[a].map((k, i) => k + v[b][i]), l = hypot(...p); v.push(p.map(k => k / l)); return v.length - 1; };
  f.forEach(([a, b, c]) => { const x = m(a, b), y = m(b, c), z = m(c, a); n.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); });
  return { v, f: n };
}

function baue() {
  const m = new Netz(), r = zufall(77), plan = planen(), rauch = [], lampen = [];
  /* Wohnhäuser */
  plan.haeuser.forEach((h, k) => {
    const weit = hypot(h.x, h.z), y = min(...plan.ecken(h).map(e => boden(...e)));
    const stock = h.hinten ? 2 : weit < 60 ? (r() < .6 ? 3 : 2) : r() < .3 ? 3 : 2;
    const E = 3.3 + (stock - 1) * 2.85 + r() * .25, traufe = !h.hinten && r() < .5;
    const wand = WAENDE[floor(r() * WAENDE.length)], dach = DAECHER[floor(r() * DAECHER.length)], art = r() < .4 ? FACHWERK : PUTZ;
    const w = traufe ? h.d : h.w, d = traufe ? h.w : h.d, RH = w * (.5 + r() * .16), saat = k * 1.713 + 3;
    h.y = y; h.hoehe = E + RH;
    m.ort(h.x, y, h.z, h.r + (traufe ? PI / 2 : 0));
    haus(m, { w, d, E, RH, wand: art === FACHWERK ? WAENDE[[1, 6, 0][k % 3]] : wand, dach, art, saat, vorn: traufe ? '-x' : '+z' });
    if (traufe && r() < .62) { const n = max(1, floor(d / 3.6)); for (let i = 0; i < n; i++) gaube(m, -w / 2 * .62, E + RH * .38 - .75, (i + .5) / n * d - d / 2, -1, wand, dach, saat + i * .37, 0); }
    const kz = (r() - .5) * d * .5, kx = w * .16 * (r() < .5 ? 1 : -1), ky = E + RH - abs(kx) / (w / 2) * RH;
    m.kasten(kx, ky - .3, kz, .8, 2, .8, farbe('#7c4a3a')); m.kasten(kx, ky + 1.7, kz, 1, .16, 1, STEINF);
    if (r() < .16 && weit < 120) rauch.push([...m.w([kx, ky + 2, kz]), r()]);
  });
  /* Haus des Kunden */
  m.ort(KUNDE.x, 0, KUNDE.z, 0);
  haus(m, { w: KUNDE.w, d: KUNDE.d, E: 6.3, RH: 5.6, wand: WAENDE[1], dach: DAECHER[2], art: FACHWERK, saat: 42.4, gr: 1 });
  m.kasten(1.6, 9.4, -1, .8, 2.2, .8, farbe('#7c4a3a'));
  /* Ihr Betrieb */
  betrieb(m);
  /* St. Gumbertus: Front mit drei Türmen */
  {
    const x = -33, z = -11, y = boden(x, z - 8) - .3; m.ort(x, y, z, 0);
    const turm = (tx, tz, b, h, hs) => {
      m.kasten(tx, -2, tz, b, h + 2, b, STEINF, STEIN, 1);
      [.42, .72, 1].forEach(q => m.kasten(tx, h * q - .3, tz, b + .7, .55, b + .7, STEINF, STEIN, 1.5));
      for (const [ex, ez] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) m.spitze(tx + ex * b * .42, h + .2, tz + ez * b * .42, .7, 0, 3.4, 4, SCHIEFER);
      m.spitze(tx, h + .2, tz, b * .62, b * .5, 2.2, 8, SCHIEFER, DACH, PI / 8); m.spitze(tx, h + 2.4, tz, b * .5, 0, hs, 8, SCHIEFER, DACH, PI / 8);
      m.kasten(tx, h + hs + 2, tz, .16, 2, .16, farbe('#d9b25a'), LICHT, .25);
      for (let s = 0; s < 4; s++) { const o = m.o.slice(), p = m.w([tx, 0, tz]); m.ort(p[0], y, p[2], s * PI / 2); const q = b / 2 + .06, u = h * .86; m.flaeche([[-1.25, u - 1.25, q], [1.25, u - 1.25, q], [1.25, u + 1.25, q], [-1.25, u + 1.25, q]], [[-1, -1], [1, -1], [1, 1], [-1, 1]], [0, 0, 0], STEINF, UHR); m.o = o; }
    };
    turm(0, 0, 7.6, 31, 17); turm(-7.4, -1, 5.8, 21, 13); turm(7.4, -1, 5.8, 21, 13);
    m.ort(x, y, z - 20, 0);
    haus(m, { w: 17, d: 34, E: 13, RH: 9, wand: STEINF, dach: DAECHER[1], art: STEIN, saat: 5 });
    m.ort(x, y, z - 41, 0); haus(m, { w: 11, d: 10, E: 12, RH: 8, wand: STEINF, dach: DAECHER[1], art: STEIN, saat: 6 });
  }
  /* St. Johannis: zwei ungleiche Türme */
  {
    const x = 36, z = -31, y = boden(x, z) - .3, a = .55; m.ort(x, y, z, a);
    const t = (tx, tz, b, h, k) => {
      m.kasten(tx, -2, tz, b, h + 2, b, STEINF, STEIN, 2);
      [.5, 1].forEach(q => m.kasten(tx, h * q - .3, tz, b + .6, .5, b + .6, STEINF, STEIN, 2.5));
      if (k) { m.spitze(tx, h, tz, b * .56, b * .54, 6, 8, STEINF, STEIN, PI / 8); m.spitze(tx, h + 6, tz, b * .62, 0, 15, 8, KUPFER, DACH, PI / 8); }
      else { m.spitze(tx, h, tz, b * .8, 0, 9, 4, DAECHER[2]); }
    };
    m.ort(x, y, z, a + PI / 2); haus(m, { w: 16, d: 27, E: 10, RH: 12, wand: STEINF, dach: DAECHER[3], art: STEIN, saat: 7 });
    m.ort(x, y, z, a); t(14, 9, 6.6, 27, 1); t(14, -8, 6.6, 24, 0);
  }
  /* Stadttor im Westen */
  {
    const y = boden(-92, 14); m.ort(-92, y, 14, PI / 2 + .1);
    for (const s of [1, -1]) m.kasten(s * 4.4, -2, 0, 3.4, 8, 9, STEINF, STEIN, 3.5);
    m.kasten(0, 5.6, 0, 12.2, 14, 9, STEINF, STEIN, 3); m.kasten(0, 19.4, 0, 13, .7, 9.8, STEINF, STEIN, 3.5);
    m.spitze(0, 20.1, 0, 7.4, 3.6, 4.2, 4, SCHIEFER); m.spitze(0, 24.3, 0, 3, 2.8, 4.4, 8, STEINF, STEIN, PI / 8); m.spitze(0, 28.7, 0, 3.6, 1, 2.6, 8, KUPFER, DACH, PI / 8); m.spitze(0, 31.3, 0, 1, 0, 5, 8, KUPFER, DACH, PI / 8);
  }
  /* Marktbrunnen */
  { const y = boden(4, 3); m.ort(4, y, 3, 0); m.spitze(0, -.5, 0, 3, 3, 1.3, 12, STEINF, STEIN, 0, 3.5); m.spitze(0, .6, 0, .5, .35, 3.4, 8, STEINF, STEIN, 0, 3.5); }
  /* Brücke über den Fluss */
  {
    const bx = -14, zc = fluss(bx); m.ort(bx, 0, zc, .08);
    const N = 30, L = 15.5, b = 4.2, oben = q => .45 + .9 * (1 - q * q), unten = q => { const k = abs(((q + 1) * 1.5) % 1 - .5) * 2; return abs(q) > .86 ? -4 : WASSER - .4 + sqrt(max(0, 1 - (k * 1.12) ** 2)) * 2.3; };
    for (let i = 0; i < N; i++) {
      const q0 = i / N * 2 - 1, q1 = (i + 1) / N * 2 - 1, z0 = q0 * L, z1 = q1 * L;
      for (const s of [1, -1]) {
        const p = [[s * b, unten(q0), z0], [s * b, unten(q1), z1], [s * b, oben(q1) + .9, z1], [s * b, oben(q0) + .9, z0]];
        m.flaeche(s > 0 ? p.slice().reverse() : p, [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], STEINF, STEIN, 3.5);
        const g = [[s * (b - .4), oben(q0), z0], [s * (b - .4), oben(q1), z1], [s * (b - .4), oben(q1) + .9, z1], [s * (b - .4), oben(q0) + .9, z0]];
        m.flaeche(s > 0 ? g : g.slice().reverse(), [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], STEINF, STEIN, 3.5);
        const d = [[s * b, oben(q0) + .9, z0], [s * b, oben(q1) + .9, z1], [s * (b - .4), oben(q1) + .9, z1], [s * (b - .4), oben(q0) + .9, z0]];
        m.flaeche(s > 0 ? d : d.slice().reverse(), [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], STEINF, STEIN, 3.5);
      }
      m.flaeche([[-b, oben(q0), z0], [-b, oben(q1), z1], [b, oben(q1), z1], [b, oben(q0), z0]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], farbe('#6e675c'), GLATT);
    }
  }
  /* Ufermauern */
  m.ort(0, 0, 0, 0);
  for (let x = -240; x < 240; x += 5) for (const s of [1, -1]) {
    const a = [x, fluss(x) - s * FB], b = [x + 5, fluss(x + 5) - s * FB], mauer = farbe('#7d7362');
    const v = [[a[0], WASSER - 1, a[1]], [b[0], WASSER - 1, b[1]], [b[0], .55, b[1]], [a[0], .55, a[1]]], w = [[0, 0], [5, 0], [5, 2], [0, 2]];
    m.flaeche(s > 0 ? v : v.slice().reverse(), w, [5, 2, 0], mauer, STEIN, 3.5);
    const o = [[a[0], .55, a[1]], [b[0], .55, b[1]], [b[0], .55, b[1] - s * .5], [a[0], .55, a[1] - s * .5]];
    m.flaeche(s > 0 ? o : o.slice().reverse(), w, [0, 0, 0], mauer, GLATT);
    const i = [[a[0], -.6, a[1] - s * .5], [b[0], -.6, b[1] - s * .5], [b[0], .55, b[1] - s * .5], [a[0], .55, a[1] - s * .5]];
    m.flaeche(s > 0 ? i.slice().reverse() : i, w, [0, 0, 0], mauer, GLATT);
  }
  /* Laternen */
  const laterne = (x, z, h = 4.6) => {
    if (abs(x - BETRIEB.x) < 9 && z > 60 && z < 82) return;
    const y = boden(x, z); m.ort(x, y, z, 0);
    m.kasten(0, 0, 0, .16, h, .16, DUNKEL); m.kasten(0, h, 0, .44, .56, .44, farbe('#ff9c38'), LICHT, 3.2); m.spitze(0, h + .56, 0, .46, 0, .4, 4, DUNKEL, GLATT);
    lampen.push([x, y + h + .3, z]);
  };
  STRASSEN.forEach((s, k) => {
    const L = s.l[s.l.length - 1]; let seite = 1;
    for (let q = 9; q < L; q += k === 0 ? 17 : k > 13 ? 34 : 21) { const [x, z, a] = punktBei(s.g, s.l, q); seite = k === 0 ? -1 : -seite; const n = fluss(x) - z; if (abs(n) > FB + 1 && !(abs(x) < 27 && abs(z) < 13) && hypot(x, z) < 165) laterne(x + cos(a) * seite * (s.b - .2) * (k === 0 ? -1 : 1), z - sin(a) * seite * (s.b - .2) * (k === 0 ? -1 : 1)); }
  });
  [[-22, -9], [-22, 10], [-8, 11], [20, 10], [20, -10], [6, -11], [-6, -3], [14, 1]].forEach(p => laterne(...p));
  /* Bäume */
  const k = kugel(), baum = (x, z, g) => {
    const y = boden(x, z), c = [farbe('#33482f'), farbe('#2c4230'), farbe('#3f4f2d')][floor(r() * 3)]; m.ort(x, y, z, r() * 6);
    m.kasten(0, -.5, 0, .35 * g, 3 * g, .35 * g, HOLZ);
    for (let b = 0; b < 3; b++) {
      const cx = (r() - .5) * 1.7 * g, cz = (r() - .5) * 1.7 * g, cy = (3 + b * 1.15) * g, R = (1.9 - b * .35) * g, s = r() * 9;
      const q = k.v.map(p => { const f = R * (1 + .16 * sin(p[0] * 5 + s) * cos(p[2] * 6 + s) + .1 * sin(p[1] * 9 + s)); return [cx + p[0] * f, cy + p[1] * f * .92, cz + p[2] * f]; });
      k.f.forEach(t => m.flaeche(t.map(i => q[i]), [[cy / g, 0], [cy / g, 0], [cy / g, 0]], [0, 0, 0], c, LAUB, r()));
    }
  };
  let n = 0;
  for (let t = 0; t < 2600 && n < 150; t++) {
    const x = (r() - .5) * 420, z = -170 + r() * 370, d = fluss(x) - z;
    if (abs(d) < FB + 2.4) continue;
    if (d < 0 && d > -60 && x > -150 && x < 66) continue;                 // Sicht der Kamera auf die Häuser am Ufer
    if (d < 0 && d > -120 && x > -40 && x < 46 && r() < .8) continue;
    if (d > 0 && d < 40 && x > -130 && x < 130) continue;
    const h = { x, z, w: 3.4, d: 3.4, r: 0 };
    if (abs(x) < 27 && abs(z) < 14) continue;
    if (plan.belegt.some(b => { const a = plan.ecken(h); return !(function () { for (const P of [a, b]) for (let i = 0; i < 4; i++) { const u = P[i], v = P[(i + 1) % 4], nx = v[1] - u[1], nz = u[0] - v[0], pr = Q => { const w = Q.map(q => q[0] * nx + q[1] * nz); return [min(...w), max(...w)]; }, [a0, a1] = pr(a), [b0, b1] = pr(b); if (a1 <= b0 || b1 <= a0) return true; } return false; })(); })) continue;
    if (STRASSEN.some(s => s.g.some(q => hypot(q[0] - x, q[1] - z) < s.b + 1.6))) continue;
    baum(x, z, .75 + r() * .7); n++;
  }
  return { netz: m.fertig(), plan, lampen, rauch };
}

/* ---------- Ihr Betrieb: Werkstatt mit Schaufenster, Schild und Transporter ---------- */
function betrieb(m) {
  const { x, z, w, d } = BETRIEB, F = d / 2, G = 2;
  m.ort(x, 0, z, 0);
  haus(m, { w, d, E: 6.35, RH: 6.4, wand: farbe('#e4d6ba'), dach: DAECHER[0], art: FACHWERK, saat: 91.3, gr: G, vorn: '' });
  m.kasten(3.2, 10.4, -2, .9, 2.4, .9, farbe('#7c4a3a'));
  // Erdgeschoss vorn: Sockel, Schaufenster, Tür, Schildleiste
  const vorn = F + .05, holz = farbe('#2b3140'), rahmen = farbe('#1c2230');
  m.kasten(0, -1, F - .02, w - .3, 4.35, .12, farbe('#c9b796'), GLATT, 0, G);
  const fx = FENSTER.x - x, fy = FENSTER.y, b = FENSTER.b, h = FENSTER.h;
  for (const [cx, cy, bb, hh] of [[fx, fy + h / 2 + .09, b + .36, .18], [fx, fy - h / 2 - .12, b + .5, .24], [fx - b / 2 - .09, fy, .18, h], [fx + b / 2 + .09, fy, .18, h]]) m.kasten(cx, cy - hh / 2, F + .1, bb, hh, .22, rahmen, GLATT, 0, G);
  m.flaeche([[fx - b / 2, fy - h / 2, vorn + .01], [fx + b / 2, fy - h / 2, vorn + .01], [fx + b / 2, fy + h / 2, vorn + .01], [fx - b / 2, fy + h / 2, vorn + .01]], [[0, 0], [1, 0], [1, 1], [0, 1]], [b, h, 0], rahmen, GLAS, 0, G);
  // Tür mit Glas
  m.kasten(3.7, 0, F + .06, 1.5, 2.75, .14, holz, GLATT, 0, G);
  m.flaeche([[3.17, .75, F + .15], [4.23, .75, F + .15], [4.23, 2.5, F + .15], [3.17, 2.5, F + .15]], [[0, 0], [1, 0], [1, 1], [0, 1]], [1.06, 1.75, 0], rahmen, GAUBE, 91, G);
  m.kasten(3.7, -.2, F + .6, 2.2, .34, 1.2, STEINF, STEIN, 3.5);
  // Schild
  m.kasten(-.1, 3.5, F + .12, 9.4, .86, .2, farbe('#141a26'), GLATT, 0, G);
  m.flaeche([[-4.7, 3.52, F + .235], [4.5, 3.52, F + .235], [4.5, 4.34, F + .235], [-4.7, 4.34, F + .235]], [[0, 0], [1, 0], [1, 1], [0, 1]], [9.2, .82, 0], holz, SCHILD, 0, G);
  // Wandleuchte und Regenrohr
  m.kasten(5.35, 2.45, F + .26, .3, .46, .3, farbe('#ffb45a'), LICHT, 5, G); m.kasten(5.35, 2.92, F + .22, .4, .08, .4, DUNKEL, GLATT, 0, G);
  m.kasten(-6.3, 0, F + .12, .13, 6.2, .13, farbe('#4a4f58'), GLATT, 0, G);
  // Pflanzkübel, Leiter an der Seite
  for (const px of [-5.35, 2.3]) { m.kasten(px, 0, F + .7, .8, .6, .8, farbe('#5b4636'), GLATT, 0, G); m.spitze(px, .55, F + .7, .55, .1, 1.35, 7, farbe('#36502f'), LAUB, 0, .4); }
  // Transporter rechts neben dem Haus, Heck zur Straße gedreht
  m.ort(x + 10.1, 0, z + F + .9, .18);
  const lack = farbe('#e9edf2');
  m.kasten(0, .55, -.5, 2.1, 2.05, 4.1, lack, GLATT, 0, G); m.kasten(0, .55, 2.15, 2, 1.05, 1.5, lack, GLATT, 0, G);
  m.flaeche([[-.98, 1.6, 2.6], [.98, 1.6, 2.6], [.94, 2.5, 1.55], [-.94, 2.5, 1.55]], [[0, 0], [0, 0], [0, 0], [0, 0]], [0, 0, 0], farbe('#101722'), GLATT, 0, G);
  for (const s of [1, -1]) {
    const q = [[s * 1, 1.6, 2.6], [s * 1, 1.6, 1.5], [s * .96, 2.5, 1.5]]; m.flaeche(s > 0 ? q : q.slice().reverse(), [[0, 0], [0, 0], [0, 0]], [0, 0, 0], farbe('#101722'), GLATT, 0, G);
    for (const rz of [-1.8, 1.9]) { const q = []; for (let k = 0; k < 12; k++) q.push([s * 1.08, .4 + sin(k / 12 * TAU) * .4, rz + cos(k / 12 * TAU) * .4]); m.flaeche(s > 0 ? q.reverse() : q, q.map(() => [0, 0]), [0, 0, 0], farbe('#08090c'), GLATT, 0, G); m.kasten(s * .96, .1, rz, .2, .5, .6, farbe('#08090c'), GLATT, 0, G); }
    m.kasten(s * .7, .95, 2.92, .36, .2, .06, farbe('#fff2cf'), LICHT, 3.2, G);
    m.kasten(s * 1.06, 1.25, -.5, .02, .5, 2.6, farbe('#f59e0b'), GLATT, 0, G);
  }
}

/* ---------- Bodenkarten: Belag, Lampenlicht, Kontaktschatten ---------- */
const KARTE = 184;                                      // halbe Kantenlänge der gemalten Karte in Metern
function karten(stadt) {
  const N = 2048, M = 1024, zeug = (g, s) => {
    g.setTransform(s / 2 / KARTE, 0, 0, s / 2 / KARTE, s / 2, s / 2);
    g.lineCap = g.lineJoin = 'round';
  };
  const leinwand = s => { const c = document.createElement('canvas'); c.width = c.height = s; return c; };
  const zug = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); };
  const r = zufall(5);
  // Belag
  const a = leinwand(N), g = a.getContext('2d'); zeug(g, N);
  g.fillStyle = '#34422f'; g.fillRect(-KARTE, -KARTE, KARTE * 2, KARTE * 2);
  for (let k = 0; k < 90; k++) { const x = (r() - .5) * 360, z = (r() - .5) * 360; if (hypot(x, z) < 110) continue; g.fillStyle = ['#3d4a2e', '#2d3b2c', '#46492f', '#33452c', '#4d4a33'][k % 5]; g.save(); g.translate(x, z); g.rotate(r() * 3); g.fillRect(-14 - r() * 18, -9 - r() * 12, 28 + r() * 36, 18 + r() * 24); g.restore(); }
  g.fillStyle = '#5a5346'; stadt.plan.haeuser.forEach(h => { if (hypot(h.x, h.z) < 122) { zug(g, stadt.plan.ecken(h, 3.2)); g.closePath(); g.fill(); } });
  STRASSEN.forEach(s => { zug(g, s.g); g.strokeStyle = '#7d766a'; g.lineWidth = s.b * 2 + 2.2; g.stroke(); });
  STRASSEN.forEach((s, k) => { zug(g, s.g); g.strokeStyle = k > 13 ? '#4c4a47' : '#57534e'; g.lineWidth = s.b * 2 - 1.4; g.stroke(); });
  g.fillStyle = '#857c6c'; g.fillRect(-27, -13.5, 54, 27); g.fillStyle = '#8d8474'; g.fillRect(BETRIEB.x - 9, BETRIEB.front, 22, 3.6);
  zug(g, STRASSEN[0].g.map(([x, z]) => [x, z + 4.6])); g.strokeStyle = '#80786a'; g.lineWidth = 2.6; g.stroke();
  // Pflastermaske
  const pf = leinwand(M), q = pf.getContext('2d'); zeug(q, M); q.fillStyle = '#000'; q.fillRect(-KARTE, -KARTE, 400, 400); q.strokeStyle = q.fillStyle = '#fff';
  STRASSEN.forEach((s, k) => { if (k < 14) { zug(q, s.g); q.lineWidth = s.b * 2 + 1.6; q.stroke(); } }); q.fillRect(-27, -13.5, 54, 27); q.fillRect(BETRIEB.x - 9, BETRIEB.front - 1, 22, 5);
  // Lampenlicht
  const l = leinwand(M), h = l.getContext('2d'); zeug(h, M); h.fillStyle = '#000'; h.fillRect(-KARTE, -KARTE, 400, 400); h.globalCompositeOperation = 'lighter';
  stadt.lampen.forEach(([x, , z]) => { const v = h.createRadialGradient(x, z, 0, x, z, 12.5); v.addColorStop(0, 'rgba(255,255,255,.78)'); v.addColorStop(.18, 'rgba(255,255,255,.46)'); v.addColorStop(.5, 'rgba(255,255,255,.13)'); v.addColorStop(1, 'rgba(255,255,255,0)'); h.fillStyle = v; h.fillRect(x - 13, z - 13, 26, 26); });
  // Kontaktschatten rund um die Häuser
  const s = leinwand(M), t = s.getContext('2d'); zeug(t, M); t.fillStyle = '#fff'; t.fillRect(-KARTE, -KARTE, 400, 400);
  const bloecke = stadt.plan.haeuser.map(v => stadt.plan.ecken(v, .2)).concat([stadt.plan.ecken({ x: BETRIEB.x, z: BETRIEB.z, w: BETRIEB.w, d: BETRIEB.d, r: 0 }), stadt.plan.ecken({ x: KUNDE.x, z: KUNDE.z, w: KUNDE.w, d: KUNDE.d, r: 0 }), stadt.plan.ecken({ x: -33, z: -30, w: 19, d: 44, r: 0 }), stadt.plan.ecken({ x: 36, z: -31, w: 34, d: 20, r: .55 })]);
  for (const [bl, al] of [[16, .5], [6, .6]]) { t.shadowColor = `rgba(0,0,0,${al})`; t.shadowBlur = bl; t.fillStyle = '#000'; bloecke.forEach(b => { zug(t, b); t.closePath(); t.fill(); }); }
  const dL = h.getImageData(0, 0, M, M), dS = t.getImageData(0, 0, M, M).data, dP = q.getImageData(0, 0, M, M).data;
  for (let i = 0; i < dL.data.length; i += 4) { dL.data[i + 1] = dS[i]; dL.data[i + 2] = dP[i]; }
  return { belag: a, licht: dL };
}

/* ---------- Matrizen (Spalten zuerst) ---------- */
const mal = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const norm = v => { const l = hypot(...v) || 1; return v.map(k => k / l); };
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function blick(auge, ziel, oben = [0, 1, 0]) {
  const z = norm(auge.map((k, i) => k - ziel[i])), x = norm(kreuz(oben, z)), y = kreuz(z, x);
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -punkt(x, auge), -punkt(y, auge), -punkt(z, auge), 1]), x, y, z };
}
function perspektive(fy, asp, n, f, ox, oy) { const t = 1 / tan(fy / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -ox, -oy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); }
function parallel(b, h, n, f) { return new Float32Array([1 / b, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); }

/* ---------- Shader ---------- */
const KOPF = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;
const GEMEINSAM = `
uniform vec3 uCam; uniform float uZeit, uNebelD, uLampe, uUmgebung; uniform vec3 uHimmel, uGrund, uLicht, uLichtRi, uNebel, uGlanz, uGlanzRi;
uniform sampler2D uKarte; uniform sampler2DShadow uSchatten; uniform mat4 uSchattenM; uniform vec4 uPuls, uBetriebL, uHell;
const vec3 LAMPE = vec3(1.,.47,.13);
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float rausch(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float balken(float x,float hw,float fw){ return clamp((min(x+fw*.5,hw)-max(x-fw*.5,-hw))/fw,0.,1.); }
float feld(vec2 p,vec2 h,vec2 fw){ return balken(p.x,h.x,fw.x)*balken(p.y,h.y,fw.y); }
vec3 karte(vec2 xz){ vec2 u=xz/${(KARTE * 2).toFixed(1)}+.5; vec2 d=smoothstep(.5,.47,abs(u-.5)); return mix(vec3(0,1,0),texture(uKarte,u).rgb,d.x*d.y); }
float schatten(vec3 P,vec3 N){ vec4 s=uSchattenM*vec4(P+N*.35,1.); vec3 q=s.xyz*.5+.5; if(q.x<.01||q.x>.99||q.y<.01||q.y>.99||q.z>1.) return 1.; float e=1./2048.,r=0.; q.z-=.0009;
  r+=texture(uSchatten,q+vec3(-e,-e*.4,0)); r+=texture(uSchatten,q+vec3(e*.4,-e,0)); r+=texture(uSchatten,q+vec3(e,e*.4,0)); r+=texture(uSchatten,q+vec3(-e*.4,e,0)); return r*.25; }
vec3 nebel(vec3 c,vec3 P){ vec3 d=P-uCam; float l=length(d); d/=l; float f=1.-exp(-pow(l*uNebelD,1.35)*mix(.45,1.,exp(-max(P.y,0.)*.045))); vec3 n=uNebel+uGlanz*pow(max(dot(d,uGlanzRi),0.),6.)*.42; return mix(c,n,f); }
vec3 beleuchten(vec3 A,vec3 N,vec3 P,float hoehe,float ao){
  vec3 k=karte(P.xz+N.xz*1.3); float lam=k.r*exp(-abs(hoehe-2.2)*.24)*uLampe;
  vec3 c=A*mix(uGrund,uHimmel,N.y*.5+.5)*uUmgebung*ao;
  c+=A*uLicht*max(dot(N,uLichtRi),0.)*schatten(P,N);
  c+=A*LAMPE*lam*2.1*(.65+.35*max(N.y,0.));
  vec3 L=uBetriebL.xyz-P; float d2=dot(L,L); L*=inversesqrt(d2); c+=A*vec3(1.,.55,.2)*uBetriebL.w*max(dot(N,L)*.8+.2,0.)*22./(d2+9.)*step(uBetriebL.z-4.1,P.z);
  return c; }
vec3 puls(vec3 P){ float d=length(P.xz-uPuls.xy)-uPuls.z; float r=exp(-d*d*.16)+.16*exp(-max(-d,0.)*.09)*step(d,0.); return vec3(.42,.68,1.)*r*uPuls.w; }
`;
const VS_STADT = KOPF + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec3 aD; layout(location=4) in vec3 aC; layout(location=5) in vec3 aA;
uniform mat4 uVP,uM; uniform vec2 uSpiegel; out vec3 vP,vN,vD,vC,vF; out vec2 vU; flat out vec3 vA;
void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vU=aU; vD=aD; vC=aC; vA=aA; if(uSpiegel.x>.5) w.y=2.*uSpiegel.y-w.y; vF=w.xyz; gl_Position=uVP*w; }`;
const FS_STADT = KOPF + GEMEINSAM + `
in vec3 vP,vN,vD,vC,vF; in vec2 vU; flat in vec3 vA; uniform vec2 uSpiegel; uniform sampler2D uBild,uSchild; uniform float uUhr,uBildDa,uRein; out vec4 o;
float linie(vec2 p,vec2 a,vec2 b,float hw,float fw){ vec2 d=b-a,q=p-a; float t=clamp(dot(q,d)/dot(d,d),0.,1.); return balken(length(q-d*t),hw,fw); }
void main(){
  float art=floor(vA.x+.01), vorn=step(.4,fract(vA.x+.01)), saat=vA.y, gr=vA.z;
  vec3 N=normalize(vN),V=normalize(uCam-vP),A=vC,E=vec3(0); vec2 uv=vU,fw=fwidth(vU)+1e-4; float ao=1.,hoehe=vU.y;
  float sp=step(.5,uSpiegel.x);
  if(sp>.5){ vec3 r=vF-uCam; float t=(uCam.y-uSpiegel.y)/(uCam.y-vF.y); vec2 Q=uCam.xz+r.xz*t; float w=sin(Q.y*2.1+uZeit*1.3+sin(Q.x*.7+uZeit*.6)*1.6)*.5+sin(Q.y*5.3-uZeit*1.9+Q.x*.9)*.3; uv.x+=w*.32; fw=max(fw,vec2(.25,2.2)); }
  float fern=max(fw.x,fw.y);
  if(art==1.||art==2.){
    float W=vD.x,Ew=vD.y,R=vD.z,G=3.3,F=2.85,n=max(1.,floor((W-.5)/2.35)),cw=W/n,cu=uv.x/cw,id=floor(cu),x=(fract(cu)-.5)*cw;
    float fl=uv.y<G?0.:1.+floor((uv.y-G)/F), y=uv.y<G?uv.y:(uv.y-G)-(fl-1.)*F, basis=fl<.5?0.:G+(fl-1.)*F;
    float ww=fl<.5?1.2:1.04,wh=1.42,sill=.95,oben=basis+sill+wh,mx=(id+.5)*cw-W*.5;
    float ok=(oben<Ew-.12||(R>0.&&abs(mx)+.85<(1.-(oben-Ew)/R)*W*.5))?1.:0.; if(id<0.||id>=n||uv.y<0.) ok=0.;
    float hz=h21(vec2(id*3.7+saat*7.1,fl*5.3+saat));
    if(hz<.07&&gr<.5) ok=0.;
    // Putz mit leichten Flecken, dunkler Sockel
    float fleck=rausch(uv*.55+saat*9.)*.5+rausch(uv*2.3+saat*3.)*.25; A*=.78+.36*fleck; A=mix(A*.55,A,smoothstep(.45,.6,uv.y)); ao=mix(.62,1.,smoothstep(-.2,3.2,uv.y));
    ao*=mix(1.,.72,smoothstep(Ew-1.1,Ew,uv.y)*step(R,.01));
    if(art==2.&&uv.y>G-.1){
      float b=0.,yy=uv.y-G,hw=.1; b=max(b,balken(mod(yy+.5*F,F)-.5*F,hw*1.15,fw.y)); b=max(b,balken(uv.y-Ew,hw,fw.y));
      b=max(b,balken(abs(x)-cw*.5,hw,fw.x)); b=max(b,balken(abs(x)-ww*.5-.14,hw*.75,fw.x)); b=max(b,balken(y-sill+.1,hw*.7,fw.y)*step(abs(x),ww*.5+.2)); b=max(b,balken(y-sill-wh-.1,hw*.7,fw.y)*step(abs(x),ww*.5+.2));
      float k=step(.5,h21(vec2(fl,id+saat))); vec2 p=vec2(abs(x),y); b=max(b,linie(p,vec2(ww*.5+.15,k>.5?0.:F),vec2(cw*.5,k>.5?F:0.),hw*.8,fern));
      A=mix(A*1.12,vec3(.052,.032,.021),b*.94);
    }
    vec2 p=vec2(x,y-sill-wh*.5),hh=vec2(ww,wh)*.5;
    // Fensterläden bei manchen Putzhäusern
    if(art==1.&&fract(saat*.731)>.45&&ok>.5){ float l=feld(vec2(abs(x)-ww*.5-.3,p.y),vec2(.25,hh.y),fw); vec3 lc=fract(saat*.37)>.5?vec3(.045,.10,.07):vec3(.13,.045,.03); A=mix(A,lc*(.8+.4*step(.5,fract(y*9.))),l); }
    A=mix(A,vec3(.5,.45,.36)*(art==2.?.5:1.),(feld(p,hh+.13,fw)-feld(p,hh,fw))*ok*.75);
    float m=feld(p,hh,fw)*ok, glas=balken(abs(p.x)-ww*.25,ww*.25-.05,fw.x)*(balken(p.y+wh*.15,wh*.35-.05,fw.y)+balken(p.y-wh*.355,wh*.145-.05,fw.y))*ok;
    // Licht hinter den Fenstern
    float schwelle=h21(vec2(id+saat*11.3,fl*2.1+saat*5.)), pegel=uHell.x; if(gr>1.5) pegel=uHell.z*1.05; else if(gr>.5) pegel=uHell.y*(schwelle<.8?1.2:0.);
    float an=ok*smoothstep(schwelle-.015,schwelle+.015,pegel); if(gr>.5&&gr<1.5) an=ok*(schwelle<.82?uHell.y:0.);
    float ton=h11(schwelle*91.7+id); vec3 lf=ton<.62?vec3(1.,.46,.12):ton<.9?vec3(1.,.58,.22):ton<.96?vec3(1.,.36,.08):vec3(.38,.56,.95);
    float raum=.62+.55*smoothstep(-hh.y,hh.y,p.y)-.28*smoothstep(.22,.5,abs(p.x)); raum=mix(raum,.85,clamp(fern*1.5,0.,1.));
    vec3 par=vec3(p.x-V.x*.0,p.y,0.); raum*=mix(1.,.55+.75*rausch(vec2(p.x*3.+saat*40.,p.y*2.+id*7.)),.55*step(fern,.2));
    vec3 dunkel=vec3(.012,.018,.03)+uHimmel*uUmgebung*.55*pow(1.-max(dot(N,V),0.),2.)+uGlanz*.25*max(dot(reflect(-V,N),uGlanzRi),0.);
    A=mix(A,vec3(.33,.31,.28),m-glas); 
    vec3 c=beleuchten(A,N,vP,hoehe,ao); c=mix(c,dunkel,glas*(1.-an));
    E+=lf*(.72+.62*ton)*raum*(gr>1.5?.92:1.)*glas*an*mix(1.,2.4,sp);
    // Haustür
    if(vorn>.5&&fl<.5){ float di=floor(h11(saat*3.3)*n); if(id==di){ float t=feld(vec2(x,y-1.12),vec2(.62,1.16),fw); c=mix(c,beleuchten(vec3(.10,.055,.03),N,vP,hoehe,1.),t); E*=1.-t; E+=LAMPE*1.6*feld(vec2(x,y-2.12),vec2(.45,.13),fw)*uLampe; } }
    c+=E; o=vec4(c,1.);
  } else if(art==3.){
    float rz=floor(uv.y/.36), v=fract(uv.y/.36), u=fract(uv.x/.26+.5*mod(rz,2.)); float d=clamp(1.-fern*3.2,0.,1.);
    float z=rausch(uv*vec2(.5,.8)+saat*5.); A*=.72+.5*z; A*=mix(1.,.86+.28*h21(vec2(floor(uv.x/.26+.5*mod(rz,2.)),rz)+saat),d);
    A*=mix(1.,smoothstep(0.,.3,v)*.55+.5,d); A*=mix(1.,.82+.18*smoothstep(0.,.16,min(u,1.-u)),d);
    vec3 c=beleuchten(A,N,vP,9.,1.); float rand=pow(1.-max(dot(N,V),0.),3.); c+=uHimmel*uUmgebung*.10*rand; o=vec4(c,1.);
  } else if(art==4.){
    vec2 q=uv/vec2(1.5,.62); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); float d=clamp(1.-fern*2.2,0.,1.); float fuge=min(min(f.x,1.-f.x)*1.5,min(f.y,1.-f.y)*.62);
    A*=.84+.3*rausch(uv*.3+saat*3.); A*=mix(1.,.86+.24*h21(floor(q)+saat),d); A*=mix(1.,.72+.28*smoothstep(0.,.05,fuge),d);
    vec3 c=beleuchten(A,N,vP,hoehe,mix(.6,1.,smoothstep(-1.,4.,uv.y)));
    if(saat<3.4||saat>4.4){ // Kirchen und Tor: Strahler von unten, hohe Fenster
      float s=exp(-max(uv.y,0.)/13.)*.8+.085; c+=A*vec3(1.,.50,.17)*s*uHell.w*(.75+.25*N.z)*step(-.5,uv.y)*step(N.y,.5);
      float W=vD.x,H=vD.y,n=max(1.,floor(W/4.2)),cw=W/n,x=(fract(uv.x/cw)-.5)*cw,b0=H*.3,b1=H*.74; if(W>4.&&H>7.&&saat<8.){ float bogen=b1-max(0.,abs(x)-.0)*1.3; float m=balken(x,.62,fw.x)*smoothstep(b0-fw.y,b0+fw.y,uv.y)*smoothstep(bogen+fw.y,bogen-fw.y,uv.y); float sp2=balken(x,.05,fw.x)+balken(mod(uv.y,1.5)-.75,.05,fw.y); c=mix(c,vec3(.02,.02,.03)+vec3(1.,.5,.18)*.34*uHell.w*(1.-.7*min(sp2,1.)),m); }
    }
    o=vec4(c,1.);
  } else if(art==5.){
    float d=rausch(vP.xz*2.2+vP.y*1.7)*.6+.55; vec3 c=beleuchten(A*d,normalize(N+vec3(0,.35,0)),vP,uv.x*1.3,mix(.55,1.1,N.y*.5+.5)); float r=pow(max(dot(-V,uGlanzRi),0.),4.); c+=A*uGlanz*r*.9; o=vec4(c,1.);
  } else if(art==6.){ float an=gr>1.5?uHell.z:uLampe; if(saat<1.) an=.25; o=vec4(mix(A*.25,A*saat*1.1,an),1.);
  } else if(art==7.){
    vec2 t=uv; vec3 b=texture(uBild,t).rgb; float an=uBetriebL.w; vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),3.);
    float sg=smoothstep(.3,.36,fract(uv.x*1.15+uv.y*.42+V.x*.6))*smoothstep(.62,.56,fract(uv.x*1.15+uv.y*.42+V.x*.6)); vec3 aus=vec3(.004,.007,.013)+uHimmel*uUmgebung*(.05+.10*uv.y+.5*fr)+uHimmel*uUmgebung*sg*.09;
    vec3 warm=vec3(1.,.72,.42)*(.55+.5*t.y); vec3 seite=mix(warm,mix(b*b*.7+b*.55+warm*.05,b,uRein),uBildDa); o=vec4(mix(aus,seite,an),1.);
  } else if(art==8.){
    vec2 p=uv-vD.xy*.5; float m=feld(p,vD.xy*.5-vec2(.2),fw),g=balken(abs(p.x)-(vD.x*.25-.1),vD.x*.25-.14,fw.x)*balken(p.y,vD.y*.5-.24,fw.y); float s=h11(saat*17.3),pg=gr>1.5?uHell.z*1.1:uHell.x; float an=smoothstep(s-.02,s+.02,pg);
    vec3 c=beleuchten(mix(A,vec3(.33,.31,.28),m),N,vP,8.,1.); c=mix(c,vec3(.012,.018,.03)+uHimmel*uUmgebung*.12,g); c+=vec3(1.,.47,.13)*1.15*g*an*(.8+.4*p.y); o=vec4(c,1.);
  } else if(art==9.){
    vec2 p=uv; float r=length(p),f=max(fw.x,fw.y); float sch=smoothstep(1.+f,1.-f,r),w=atan(p.x,p.y); float str=balken(mod(w+.2618,.5236)-.2618,.05/max(r,.2),f/max(r,.2))*step(.74,r)*step(r,.93);
    float hm=uUhr*6.28318,hh2=uUhr*6.28318/12.; float z=max(linie(p,vec2(0),.8*vec2(sin(hm),cos(hm)),.05,f),linie(p,vec2(0),.52*vec2(sin(hh2),cos(hh2)),.075,f)); if(sch<.02) discard;
    vec3 z0=vec3(1.,.74,.42)*(.62*uHell.w+uUmgebung*.2); o=vec4(mix(z0,vec3(.02),max(str,z)),1.);
  } else if(art==10.){
    float t=texture(uSchild,uv).r; vec3 c=beleuchten(vec3(.012,.016,.028),N,vP,3.,1.); vec3 lb=mix(vec3(.10,.11,.13)*uUmgebung*3.,vec3(1.,.66,.26)*3.6,uHell.z>.0?uBetriebL.w:0.); float hof=texture(uSchild,uv).g; o=vec4(c+lb*t+vec3(1.,.5,.12)*hof*.5*uBetriebL.w,1.);
  } else { vec3 c=beleuchten(A,N,vP,1.5,.95); o=vec4(c,1.); }
  o.rgb+=puls(vP)*(.35+.65*abs(N.y))*(art==6.?0.:1.)*(.25+2.*dot(A,vec3(.33)));
  if(sp>.5){ o.rgb*=.8; }
  o.rgb=nebel(o.rgb,vF);
}`;
const VS_BODEN = KOPF + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; out vec3 vP,vN; void main(){ vP=aP; vN=aN; gl_Position=uVP*vec4(aP,1.); }`;
const FS_BODEN = KOPF + GEMEINSAM + `
in vec3 vP,vN; uniform sampler2D uBelag; out vec4 o; float fluss(float x){ return 88.+7.*sin(x*.018+.6); }
void main(){
  if(abs(vP.z-fluss(vP.x))<${(FB - .25).toFixed(2)}) discard;
  vec2 u=vP.xz/${(KARTE * 2).toFixed(1)}+.5; vec2 d=smoothstep(.5,.46,abs(u-.5)); float in_=d.x*d.y; vec3 A=mix(vec3(.034,.052,.028),pow(texture(uBelag,u).rgb,vec3(2.2)),in_); vec3 k=karte(vP.xz);
  float l=length(vP-uCam); A*=.75+.5*rausch(vP.xz*.35)*.6+.25*rausch(vP.xz*1.7);
  // Pflastersteine nur in der Nähe
  float nah=k.b*(1.-smoothstep(45.,120.,l)); vec3 N=normalize(vN); if(nah>.01){ vec2 q=vP.xz*2.6; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float r=max(abs(f.x),abs(f.y)*1.05); float s=smoothstep(.5,.36,r); float ton=h21(floor(q)); A*=mix(1.,(.55+.45*s)*(.8+.45*ton),nah); N=normalize(N+vec3(f.x,0,f.y)*.35*s*nah); }
  vec3 V=normalize(uCam-vP); vec3 c=beleuchten(A,N,vP,.5,k.g);
  // feuchter Glanz auf dem Pflaster
  float fr=pow(1.-max(dot(N,V),0.),4.); c+=(uHimmel*uUmgebung*.35+LAMPE*k.r*uLampe*.5)*fr*k.b*k.g;
  c+=puls(vP)*(.10+A*1.6); o=vec4(nebel(c,vP),1.);
}`;
const VS_VOLL = KOPF + `out vec2 vU; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vU=p; gl_Position=vec4(p*2.-1.,.99999,1.); }`;
const FS_HIMMEL = KOPF + `
in vec2 vU; uniform vec3 uX,uY,uZ,uNebel,uMitte,uZenit,uGlanz,uGlanzRi,uMondRi; uniform vec4 uSicht; uniform float uSterne,uSonne,uZeit; out vec4 o;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float rausch(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*rausch(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){
  vec2 q=(vU*2.-1.+uSicht.zw)*uSicht.xy; vec3 d=normalize(uX*q.x+uY*q.y-uZ); float unten=step(d.y,0.); d.y=abs(d.y); float t=d.y;
  float g=max(dot(d,uGlanzRi),0.); vec3 c=mix(uNebel,uMitte,smoothstep(0.,.2,t)); c=mix(c,uZenit,smoothstep(.12,.62,t));
  c+=uGlanz*(pow(g,6.)*.75*exp(-t*mix(9.,4.,uSonne))+pow(g,40.)*.45);
  // Wolkenschleier
  float w=fbm(vec2(atan(d.x,-d.z)*3.2+uZeit*.004,t*17.)); w=smoothstep(.46,.86,w)*smoothstep(.02,.1,t)*smoothstep(.55,.12,t); c=mix(c,mix(uMitte*1.25+uNebel*.2,uGlanz*1.15+uNebel*.35,clamp(pow(g,mix(7.,2.2,uSonne))*1.2*exp(-t*mix(4.,0.,uSonne)),0.,1.)),w*mix(.34,.55,uSonne));
  // Sterne
  if(uSterne>.01){ vec2 s=vec2(atan(d.x,-d.z)*90.,d.y*110.); vec2 i=floor(s),f=fract(s)-.5; float z=h21(i); vec2 v=(vec2(h21(i+3.),h21(i+9.))-.5)*.6; float hell=step(.965,z)*smoothstep(.13,.0,length(f-v))*(.5+.5*sin(uZeit*(1.+z*3.)+z*90.)*.5+.25); c+=vec3(.8,.88,1.)*hell*uSterne*smoothstep(.08,.3,t)*1.4; }
  float md=dot(d,uMondRi); c+=vec3(1.,.95,.85)*(smoothstep(.99962,.99972,md)*2.4+pow(max(md,0.),900.)*.35)*uSterne;
  c+=vec3(1.,.72,.38)*(smoothstep(.99965,.9998,g)*9.+pow(g,900.)*1.3+pow(g,90.)*.35)*uSonne;
  // ferne Hügelketten
  float az=atan(d.x,-d.z); for(int k=2;k>=0;k--){ float fk=float(k); float h=.012+.017*fk+.02*(rausch(vec2(az*(3.+fk*1.7)+fk*13.,1.))-.3)+.004*rausch(vec2(az*40.,fk)); float a=smoothstep(h+.0012,h-.0012,t); c=mix(c,mix(uNebel*.55,uNebel+uGlanz*pow(g,6.)*.42,.42+.24*fk),a); }
  o=vec4(c*mix(1.,.6,unten),1.);
}`;
const VS_WASSER = KOPF + `layout(location=0) in vec3 aP; uniform mat4 uVP; out vec3 vP; void main(){ vP=aP; gl_Position=uVP*vec4(aP,1.); }`;
const FS_WASSER = KOPF + GEMEINSAM + `in vec3 vP; out vec4 o;
void main(){ vec2 p=vP.xz; float t=uZeit; float a=rausch(p*vec2(.5,1.7)+vec2(t*.35,t*.2)),b=rausch(p*vec2(1.1,3.9)-vec2(t*.3,-t*.5)); vec3 N=normalize(vec3((a-.5)*.16,1.,(b-.5)*.34)); vec3 V=normalize(uCam-vP); float f=.05+.95*pow(1.-max(dot(N,V),0.),4.); vec3 k=karte(p);
  vec3 c=mix(vec3(.006,.014,.024),uHimmel*uUmgebung*.55,f*.55); vec3 R=reflect(-V,N); c+=uGlanz*pow(max(dot(R,uGlanzRi),0.),24.)*1.6; c+=LAMPE*k.r*uLampe*.10; float funkel=smoothstep(.62,.95,b)*f; c+=(uHimmel*uUmgebung*.6+uGlanz*.2)*funkel*.35;
  c+=puls(vP)*.12; o=vec4(nebel(c,vP),mix(.62,.26,f)+funkel*.12); }`;
/* Leuchtpunkte, Rauch und Lichtsäulen: immer zur Kamera gedrehte Flächen */
const VS_PUNKT = KOPF + `layout(location=0) in vec4 aO; layout(location=1) in vec4 aF; layout(location=2) in vec4 aT; uniform mat4 uVP; uniform vec3 uX,uY; out vec2 vU; out vec4 vF; flat out vec2 vT; out vec3 vP;
void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.; vec3 y=aT.y>.5?vec3(0,1,0):uY; vec3 p=aO.xyz+uX*q.x*aO.w+y*q.y*aO.w*aT.x; vU=q; vF=aF; vT=aT.zw; vP=p; gl_Position=uVP*vec4(p,1.); }`;
const FS_PUNKT = KOPF + GEMEINSAM + `in vec2 vU; in vec4 vF; flat in vec2 vT; in vec3 vP; out vec4 o;
void main(){ float r=length(vU);
  if(vT.x<.5){ float a=pow(max(1.-r,0.),2.6); o=vec4(vF.rgb*a*vF.a,0.); }                       // Lichthof
  else if(vT.x<1.5){ float a=smoothstep(1.,.1,r+.35*(rausch(vU*2.1+vT.y*17.)-.5)); vec3 c=nebel(vF.rgb,vP); a*=vF.a; o=vec4(c*a,a); }   // Rauch, Dunst
  else { float a=exp(-abs(vU.x)*5.)*smoothstep(1.,-.6,vU.y)*smoothstep(-1.,-.9,vU.y); o=vec4(vF.rgb*a*vF.a,0.); }      // Lichtsäule
}`;
const VS_WEG = KOPF + `layout(location=0) in vec4 aP; layout(location=1) in float aS; uniform mat4 uVP; out float vL,vS; void main(){ vL=aP.w; vS=aS; gl_Position=uVP*vec4(aP.xyz,1.); }`;
const FS_WEG = KOPF + `in float vL,vS; uniform float uWeg,uLang,uZeit,uStark; out vec4 o; void main(){ float kopf=uWeg*uLang; if(vL>kopf) discard; float b=1.-vS*vS; float str=.55+.45*smoothstep(.2,.5,abs(fract(vL/4.2-uZeit*.7)-.5)*2.); float sp=exp(-(kopf-vL)*.18)*step(uWeg,.999); o=vec4(vec3(1.,.44,.06)*(b*str*1.25+sp*3.*b)*uStark,0.); }`;
const VS_TIEFE = KOPF + `layout(location=0) in vec3 aP; uniform mat4 uVP; void main(){ gl_Position=uVP*vec4(aP,1.); }`;
const FS_TIEFE = KOPF + `void main(){}`;
const FS_RUNTER = KOPF + `in vec2 vU; uniform sampler2D uT; uniform vec2 uPx; uniform float uErst; out vec4 o; vec3 s(vec2 d){ return min(texture(uT,vU+d*uPx).rgb,vec3(24.)); }
void main(){ vec3 a=s(vec2(-2,2)),b=s(vec2(0,2)),c=s(vec2(2,2)),d=s(vec2(-2,0)),e=s(vec2(0)),f=s(vec2(2,0)),g=s(vec2(-2)),h=s(vec2(0,-2)),i=s(vec2(2,-2)),j=s(vec2(-1,1)),k=s(vec2(1)),l=s(vec2(-1)),m=s(vec2(1,-1));
  o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.); }`;
const FS_HOCH = KOPF + `in vec2 vU; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; out vec4 o; vec3 s(vec2 d){ return texture(uT,vU+d*uPx).rgb; }
void main(){ o=vec4((s(vec2(0))*4.+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*2.+s(vec2(-1))+s(vec2(1))+s(vec2(-1,1))+s(vec2(1,-1)))/16.*uK,1.); }`;
const FS_ENDE = KOPF + `in vec2 vU; uniform sampler2D uT,uB,uW; uniform vec2 uPx; uniform vec4 uScharf; uniform float uZeit,uBel,uBluete,uVig,uDunkel,uRein; uniform vec3 uGrund2; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c=texture(uT,vU).rgb; float k=smoothstep(uScharf.y,uScharf.y+uScharf.z,abs(vU.y-uScharf.x))*uScharf.w;
  if(k>.01){ vec3 b=vec3(0); float s=0.; for(int i=0;i<10;i++){ float a=float(i)*2.39996,r=sqrt((float(i)+.5)/10.); vec2 d=vec2(cos(a),sin(a))*r*uPx*(1.+k*5.); vec3 t=texture(uW,vU+d).rgb; b+=t; s+=1.; } c=mix(c,b/s,min(k*1.6,1.)); }
  c+=texture(uB,vU).rgb*uBluete; c*=uBel; vec2 v=(vU-.5)*vec2(1.,.9); c*=1.-uVig*smoothstep(.18,.85,length(v)*1.25);
  c=mix(aces(c),clamp(c,0.,1.),uRein); c=mix(pow(c,vec3(1./2.2)),mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),uRein); c=mix(c,uGrund2,uDunkel); c+=(h(gl_FragCoord.xy+fract(uZeit)*61.)-.5)*.018; o=vec4(c,1.); }`;

/* ---------- Kamerafahrt: [p, Auge, Ziel, Bildwinkel, Versatz x, Versatz y, Schärfe-Mitte, Schärfe-Breite, Unschärfe] ---------- */
const FAHRT = quer => {
  const B = BETRIEB, K = KUNDE, o = quer ? 1 : 0, u = 1 - o;
  return [
    [0, [-20, 40, 236], [2, 14, 4], 25, .27 * o, -.24 * u, .48, .24, .8],
    [.10, [-26, 32, 204], [-10, 10, 22], 24, .20 * o, -.16 * u, .48, .18, .8],
    [.17, [K.x - 13, 7.5, 126], [K.x + 1, 4.6, K.z], 26, .38 * o, -.14 * u, .45, .24, .55],
    [.25, [K.x - 6, 8.5, 128], [K.x + 1, 5.2, K.z], 26, .38 * o, -.14 * u, .45, .24, .55],
    [.35, [-18, 62, 178], [0, 2, 8], 29, .26 * o, -.22 * u, .5, .14, .85],
    [.44, [0, 58, 172], [6, 2, 12], 29, .26 * o, -.22 * u, .5, .14, .85],
    [.515, [B.x + 12, 5.2, 112], [B.x + 1, 4.8, B.z], 27, .46 * o, -.12 * u, .45, .28, .4],
    [.60, [B.x + 5, 3.6, 104], [B.x + 1, 5, B.z], 27, .44 * o, -.10 * u, .45, .3, .35],
    [.70, [B.x + 1, 3.8, 101], [B.x, 5, B.z], 27, .44 * o, -.10 * u, .45, .3, .35],
    [.80, [quer ? -8 : 7, 27, 172], [quer ? -9 : 9, 6, 62], 30, .0 * o, -.10 * u, .46, .26, .6],
    [.865, [quer ? -4 : 9, 24, 166], [quer ? -6 : 11, 6, 62], 30, .0 * o, -.10 * u, .46, .26, .55],
    [.94, [FENSTER.x + 1.4, 3, 92], [FENSTER.x, 2.4, FENSTER.z], 28, 0, 0, .5, .5, 0],
    [1, null, null, 28, 0, 0, .5, .5, 0]
  ];
};
const MORGEN = quer => [
  [0, [-70, 24, 150], [20, 9, 0], 33, quer ? .02 : 0, quer ? -.16 : -.2, .5, .2, .55],
  [1, [-88, 17, 124], [30, 13, -8], 36, quer ? .02 : 0, quer ? -.2 : -.24, .52, .22, .5]
];
function kurve(k, p) {                                  // Hermite mit ungleichen Abständen, C1-stetig
  const z = k.map(e => [e[0], ...e[1], ...e[2], ...e.slice(3)]); p = klemm(p, z[0][0], z[z.length - 1][0]);
  let i = 0; while (i < z.length - 2 && p > z[i + 1][0]) i++;
  const a = z[i], b = z[i + 1], v = z[i - 1], n = z[i + 2], h = b[0] - a[0], t = (p - a[0]) / h, t2 = t * t, t3 = t2 * t;
  return a.map((_, c) => {
    const ab = (b[c] - a[c]) / h, l = v ? (a[c] - v[c]) / (a[0] - v[0]) : 0, r = n ? (n[c] - b[c]) / (n[0] - b[0]) : 0;
    const ma = v ? (l * ab <= 0 ? 0 : 2 * l * ab / (l + ab)) : 0, mb = n ? (ab * r <= 0 ? 0 : 2 * ab * r / (ab + r)) : 0;   // harmonisches Mittel: kein Überschwingen
    return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * ma + (-2 * t3 + 3 * t2) * b[c] + (t3 - t2) * h * mb;
  });
}
const NACHT = { himmel: [.040, .080, .200], grund: [.012, .016, .032], licht: [.105, .185, .42], ri: norm([-.6, .56, .5]), nebel: [.017, .040, .092], mitte: [.009, .024, .070], zenit: [.003, .007, .024], glanz: [.27, .105, .022], glanzRi: norm([-.42, .015, -.9]), sterne: 1, sonne: 0, bel: 1.5, bluete: .16, dichte: .0024 };
const FRUEH = { himmel: [.22, .31, .54], grund: [.13, .095, .085], licht: [2.7, 1.18, .42], ri: norm([.83, .21, -.46]), nebel: [.60, .34, .235], mitte: [.33, .36, .52], zenit: [.075, .155, .38], glanz: [1.05, .42, .11], glanzRi: norm([.83, .075, -.46]), sterne: 0, sonne: 1, bel: .92, bluete: .12, dichte: .0021 };

function bauen(canvas, opt = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  if (!gl) return null;
  const F16 = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const ANI = gl.getExtension('EXT_texture_filter_anisotropic');
  let FMT = F16 ? gl.RGBA16F : gl.RGBA8;

  const stadt = baue(), bilder = karten(stadt);
  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, q] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); p['s' + t] = s; }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Shader: ' + (gl.getShaderInfoLog(p['s' + gl.VERTEX_SHADER]) || '') + (gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER]) || '') + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  };
  const setzeU = (P, o) => { for (const k in o) { const u = P.u[k], v = o[k]; if (!u) continue; const [l, t] = u;
    if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else gl.uniform1i(l, v); } };
  const P = { stadt: prog(VS_STADT, FS_STADT), boden: prog(VS_BODEN, FS_BODEN), himmel: prog(VS_VOLL, FS_HIMMEL), wasser: prog(VS_WASSER, FS_WASSER), punkt: prog(VS_PUNKT, FS_PUNKT), weg: prog(VS_WEG, FS_WEG), tiefe: prog(VS_TIEFE, FS_TIEFE), runter: prog(VS_VOLL, FS_RUNTER), hoch: prog(VS_VOLL, FS_HOCH), ende: prog(VS_VOLL, FS_ENDE) };

  /* Puffer */
  const netz = (v, i, teile, stride) => {
    const a = gl.createVertexArray(); gl.bindVertexArray(a);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    let o = 0; teile.forEach((n, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, stride * 4, o * 4); o += n; });
    if (i) { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return { a, b, n: i ? i.length : v.length / stride };
  };
  const N_STADT = netz(stadt.netz.v, stadt.netz.i, [3, 3, 2, 3, 3, 3], SCHRITT);
  // Gelände: außen grob, in der Mitte fein
  const N_BODEN = (() => {
    const n = 190, v = [], ix = [], k = t => Math.sign(t) * (abs(t) * 150 + abs(t) ** 4 * 1150);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = k(i / n * 2 - 1), z = k(j / n * 2 - 1) + 30, e = 1.2, h = boden(x, z); v.push(x, h, z, ...norm([(boden(x - e, z) - boden(x + e, z)) / (2 * e), 1, (boden(x, z - e) - boden(x, z + e)) / (2 * e)])); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
    return netz(new Float32Array(v), new Uint32Array(ix), [3, 3], 6);
  })();
  const N_WASSER = (() => { const v = []; for (let x = -900; x < 900; x += 12) { const a = fluss(x), b = fluss(x + 12), y = WASSER; v.push(x, y, a - 11.4, x, y, a + 11.4, x + 12, y, b - 11.4, x + 12, y, b - 11.4, x, y, a + 11.4, x + 12, y, b + 11.4); } return netz(new Float32Array(v), null, [3], 3); })();
  // Weg vom Kunden zum Betrieb, unten am Fluss entlang
  let wegLang = 0;
  const N_WEG = (() => {
    const p = [[KUNDE.x + 1, KUNDE.z + KUNDE.d / 2 + .4]]; for (let x = KUNDE.x + 3; x <= BETRIEB.x; x += 2) p.push([x, fluss(x) - 17.1]); p.push([BETRIEB.x + 2.6, BETRIEB.front + 1.2]);
    const g = glatt(p, .8), l = laengen(g), v = []; wegLang = l[l.length - 1];
    g.forEach((q, i) => { const a = g[max(0, i - 1)], b = g[min(g.length - 1, i + 1)], n = norm([b[1] - a[1], a[0] - b[0]]); for (const s of [-1, 1]) v.push(q[0] + n[0] * s * .62, boden(...q) + .22, q[1] + n[1] * s * .62, l[i], s); });
    return netz(new Float32Array(v), null, [4, 1], 5);
  })();
  // Autos
  const auto = c => {
    const m = new Netz(), P = [[-2.05, .38], [2.05, .38], [2.12, .74], [1.72, .92], [.92, 1.02], [.2, 1.5], [-1.3, 1.5], [-1.86, 1.02], [-2.1, .9]], W = .86, sw = farbe('#0c1018');
    const n0 = P.map(() => [0, 0]);
    for (const x of [1, -1]) {
      const q = P.map(([z, y]) => [x * (y > 1.1 ? W - .13 : W), y, z]); m.flaeche(x > 0 ? q.slice().reverse() : q, n0, [0, 0, 0], c, GLATT);
      const g = [[.78, 1.05], [.16, 1.42], [-1.24, 1.42], [-1.66, 1.05]].map(([z, y]) => [x * (y > 1.2 ? W - .08 : W + .012), y, z]); m.flaeche(x > 0 ? g : g.slice().reverse(), n0.slice(0, 4), [0, 0, 0], sw, GLATT);
      for (const z of [1.3, -1.28]) { const r = []; for (let k = 0; k < 10; k++) r.push([x * (W + .03), .34 + sin(k / 10 * TAU) * .34, z + cos(k / 10 * TAU) * .34]); m.flaeche(x > 0 ? r.slice().reverse() : r, n0.concat(n0).slice(0, 10), [0, 0, 0], farbe('#06080b'), GLATT); }
      m.kasten(x * .6, .62, 2.08, .36, .14, .08, farbe('#fff0cc'), LICHT, 6); m.kasten(x * .62, .74, -2.08, .34, .13, .06, farbe('#ff2412'), LICHT, 4);
    }
    for (let i = 1; i < P.length - 1; i++) { const [z0, y0] = P[i], [z1, y1] = P[i + 1], w0 = y0 > 1.1 ? W - .13 : W, w1 = y1 > 1.1 ? W - .13 : W; m.flaeche([[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], n0.slice(0, 4), [0, 0, 0], i === 4 || i === 6 ? sw : c, GLATT); }
    const f = m.fertig(); return netz(f.v, f.i, [3, 3, 2, 3, 3, 3], SCHRITT);
  };
  const AUTOS = ['#7d8794', '#7a1d1d', '#1f3a5f', '#c7ccd2'].map(h => auto(farbe(h)));
  const fahrten = [[0, .1, 7, 1], [0, .55, 6, -1], [0, .86, 7.5, 1], [1, .2, 7, 1], [2, .6, 7, -1], [3, .4, 6, 1], [4, .3, 6, -1], [4, .8, 6, 1], [7, .5, 5.5, 1], [8, .2, 5.5, -1]];

  /* Texturen */
  const tex = (q, o = {}) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !!o.um);
    gl.texImage2D(gl.TEXTURE_2D, 0, o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (ANI) gl.texParameterf(gl.TEXTURE_2D, ANI.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  };
  const T = { belag: tex(bilder.belag), karte: tex(bilder.licht), leer: tex(new ImageData(new Uint8ClampedArray([40, 30, 20, 255]), 1, 1)) };
  const schrift = opt.schrift || '"Archivo","Arial Black",Arial,sans-serif';
  const malen = (b, h, f) => { const c = document.createElement('canvas'); c.width = b; c.height = h; f(c.getContext('2d')); return c; };
  T.schild = tex(malen(1024, 92, g => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 92); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 66px ${schrift}`; try { g.fontStretch = 'expanded'; g.letterSpacing = '9px'; } catch (e) {}
    g.shadowColor = '#0f0'; g.shadowBlur = 26; g.fillStyle = '#0f0'; g.fillText('IHR BETRIEB', 512, 50); g.shadowBlur = 0; g.globalCompositeOperation = 'lighter'; g.fillStyle = '#f00'; g.fillText('IHR BETRIEB', 512, 50);
  }), { um: 1 });
  // Bild im Schaufenster
  let bildDa = 0; T.bild = T.leer;
  const bildLaden = url => { const i = new Image(); i.decoding = 'async'; i.onload = () => { T.bild = tex(i, { um: 1, srgb: 1 }); bildDa = 1; api.neu = true; }; i.src = url; };

  /* Schattenkarte */
  const SG = 2048, sT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sT); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SG, SG);
  for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  const sF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sT, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  let schattenRi = null, schattenM = null;
  function schatten(ri) {
    if (schattenRi && punkt(schattenRi, ri) > .99998) return;
    schattenRi = ri; const mitte = [0, 0, 6], v = blick(mitte.map((c, i) => c + ri[i] * 260), mitte); schattenM = mal(parallel(142, 100, 40, 520), v.m);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sF); gl.viewport(0, 0, SG, SG); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.tiefe.p); setzeU(P.tiefe, { uVP: schattenM });
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3); gl.disable(gl.CULL_FACE); gl.bindVertexArray(N_STADT.a); gl.drawElements(gl.TRIANGLES, N_STADT.n, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  /* Bildpuffer */
  let B = 0, H = 0, ziel = null;
  const flaeche = (b, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, b, h); for (const [a, c] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, c); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, b, h }; };
  const weg = z => { if (!z) return; [z.szene, ...z.r, ...z.h].forEach(q => { gl.deleteTexture(q.t); gl.deleteFramebuffer(q.f); }); gl.deleteFramebuffer(z.ms); z.rb.forEach(q => gl.deleteRenderbuffer(q)); };
  function puffer(b, h) {
    weg(ziel); B = b; H = h;
    const proben = min(4, (gl.getInternalformatParameter(gl.RENDERBUFFER, FMT, gl.SAMPLES) || [0])[0] || 0);
    const ms = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()]; gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    [[FMT, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([f, a], i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, proben, f, b, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, rb[i]); });
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && FMT !== gl.RGBA8) { gl.deleteFramebuffer(ms); rb.forEach(q => gl.deleteRenderbuffer(q)); ziel = null; FMT = gl.RGBA8; return puffer(b, h); }
    const r = [], hh = []; let x = b, y = h; for (let i = 0; i < 6; i++) { x = max(2, x >> 1); y = max(2, y >> 1); r.push(flaeche(x, y)); hh.push(flaeche(x, y)); }
    ziel = { ms, rb, szene: flaeche(b, h), r, h: hh };
  }

  /* Punkte */
  const PMAX = 900, pV = gl.createVertexArray(), pB = gl.createBuffer(), pD = new Float32Array(PMAX * 12); gl.bindVertexArray(pV); gl.bindBuffer(gl.ARRAY_BUFFER, pB); gl.bufferData(gl.ARRAY_BUFFER, pD.byteLength, gl.DYNAMIC_DRAW);
  [0, 1, 2].forEach(k => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k, 1); }); gl.bindVertexArray(null);
  const leerV = gl.createVertexArray();

  const binde = (P, o) => { let i = 0; for (const k in o) { const u = P.u[k]; if (!u) continue; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, o[k]); gl.uniform1i(u[0], i++); } };
  const voll = (p, f, b, h, texe, u) => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, b, h); gl.useProgram(p.p); binde(p, texe); setzeU(p, u); gl.bindVertexArray(leerV); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const flackern = (p, a, b, umkehr) => { const t = klemm((p - a) / (b - a)); if (t <= 0) return umkehr ? 0 : 1; if (t >= 1) return umkehr ? 1 : 0; const w = [0, 1, 0, 0, 1, .2, 1][floor(t * 7)]; return umkehr ? w * (.4 + .6 * t) : 1 - (1 - w) * (.3 + .7 * t); };

  let letzte = null;
  const api = {
    neu: true, canvas, gl, orte: { BETRIEB, KUNDE, MITBEWERBER: MITBEWERBER.quer, FENSTER },
    groesse(b, h, dpr = 1) { const x = max(2, Math.round(b * dpr)), y = max(2, Math.round(h * dpr)); if (x === B && y === H) return; canvas.width = x; canvas.height = y; puffer(x, y); api.neu = true; },
    /* Weltpunkt in Bildschirmanteilen (0 bis 1) */
    wo(p) { if (!letzte) return null; const m = letzte, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return w > 0 ? [x / w * .5 + .5, .5 - y / w * .5] : null; },
    zeichne({ p = 0, morgen = -1, t = 0, mx = 0, my = 0, dunkel = 0, grund = [.043, .071, .125], kamera = null } = {}) {
      if (gl.isContextLost() || !ziel) return;
      api.neu = false;
      const asp = B / H, quer = asp > 1, frueh = morgen >= 0, m = frueh ? klemm(morgen) : 0;
      const mitbewerber = api.orte.MITBEWERBER = quer ? MITBEWERBER.quer : MITBEWERBER.hoch;
      /* Kamera */
      let k;
      if (frueh) k = kurve(MORGEN(quer), m);
      else {
        const f = FAHRT(quer), e = f[f.length - 1], fw = e[3] * PI / 180, d = min(FENSTER.h / 2 / tan(fw / 2), FENSTER.b / 2 / (tan(fw / 2) * asp)) * .985;
        e[1] = [FENSTER.x, FENSTER.y, FENSTER.z + d]; e[2] = [FENSTER.x, FENSTER.y, FENSTER.z]; k = kurve(f, p);
      }
      if (kamera) k = [0, ...kamera[0], ...kamera[1], kamera[2], 0, 0, .5, .5, 0];
      const ende = frueh || kamera ? 0 : weich(.9, .97, p), wg = 1 - ende;
      let [, ex, ey, ez, zx, zy, zz, fov, ox, oy, sm, sb, su] = k;
      const at = wg * (frueh ? .8 : 1); const ab = hypot(ex - zx, ey - zy, ez - zz) * .012;
      ex += (mx * 1.9 + sin(t * .13) * .5) * ab * at; ey += (-my * 1. + sin(t * .17 + 1) * .3) * ab * at;
      let fy = fov * PI / 180; if (!quer) fy = 2 * atan(tan(fy / 2) * misch(klemm(1.18 / asp * .72, 1, 1.75), 1, ende)); else if (asp < 1.5) fy = 2 * atan(tan(fy / 2) * misch(1.5 / asp, 1, ende));
      const auge = [ex, ey, ez], v = blick(auge, [zx, zy, zz]), VP = mal(perspektive(fy, asp, .4, 2600, ox, oy), v.m); letzte = VP;
      /* Stimmung */
      const S = {}, q = frueh ? weich(0, .85, m) : 0; for (const n in NACHT) S[n] = Array.isArray(NACHT[n]) ? NACHT[n].map((a, i) => misch(a, FRUEH[n][i], q)) : misch(NACHT[n], FRUEH[n], q);
      const ri = frueh ? (q < .28 ? NACHT.ri : FRUEH.ri) : NACHT.ri; if (frueh) S.licht = q < .28 ? NACHT.licht.map(a => a * (1 - q / .28)) : FRUEH.licht.map(a => a * weich(.28, 1, q)); S.glanzRi = q < .12 ? NACHT.glanzRi : FRUEH.glanzRi; if (frueh) S.glanz = q < .12 ? NACHT.glanz.map(a => a * (1 - q / .12)) : FRUEH.glanz.map(a => a * weich(.12, .9, q));
      const lampe = frueh ? 1 - weich(.45, .9, q) : 1, hausStrom = frueh ? 1 : p < .4 ? flackern(p, .165, .2) : flackern(p, .845, .875, 1), an = frueh ? 1 : flackern(p, .605, .665, 1);
      const pr = klemm((p - .285) / .175), ps = frueh ? 0 : weich(0, .06, pr) * (1 - weich(.72, 1, pr)) * .8, laden = an * (frueh ? misch(1, .5, q) : 1);
      const uhr = frueh ? 6.2 + m * .75 : 20.5;
      schatten(ri);
      const G = { uVP: VP, uCam: auge, uZeit: t % 3600, uNebelD: S.dichte, uLampe: lampe, uUmgebung: 1, uHimmel: S.himmel, uGrund: S.grund, uLicht: S.licht, uLichtRi: ri, uNebel: S.nebel, uGlanz: S.glanz, uGlanzRi: S.glanzRi, uSchattenM: schattenM, uPuls: [KUNDE.x, KUNDE.z, pr * 215, ps], uBetriebL: [BETRIEB.x - .5, 3, BETRIEB.front + 2.6, laden], uHell: [frueh ? misch(.56, .10, q) : .56, hausStrom, frueh ? misch(1, .45, q) : an, frueh ? 1 - weich(.4, .8, q) : 1], uUhr: uhr, uX: v.x, uY: v.y, uZ: v.z };
      gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, sT);
      const los = (P, texe, u) => { gl.useProgram(P.p); setzeU(P, G); if (u) setzeU(P, u); binde(P, texe); if (P.u.uSchatten) { gl.uniform1i(P.u.uSchatten[0], 7); } };
      const EINS = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ziel.ms); gl.viewport(0, 0, B, H); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      const TS = { uKarte: T.karte, uBild: T.bild, uSchild: T.schild };
      los(P.stadt, TS, { uM: EINS, uSpiegel: [0, 0], uBildDa: bildDa, uRein: ende }); gl.bindVertexArray(N_STADT.a); gl.drawElements(gl.TRIANGLES, N_STADT.n, gl.UNSIGNED_INT, 0);
      /* Autos */
      const punkte = []; const pz = (x, y, z, r, c, a, hr = 1, auf = 0, typ = 0, s = 0) => punkte.push(x, y, z, r, c[0], c[1], c[2], a, hr, auf, typ, s);
      fahrten.forEach(([w, s0, tempo, r], i) => {
        const st = STRASSEN[w], L = st.l[st.l.length - 1]; let s = (s0 * L + t * tempo * .55) % L; if (r < 0) s = L - s; const [x, z, a] = punktBei(st.g, st.l, s), aa = r > 0 ? a : a + PI, sx = x - cos(aa) * 1.55, sz = z + sin(aa) * 1.55; if (hypot(x, z) > 150 || p > .955) return;
        const y = w === 4 && abs(z - fluss(x)) < 15.5 ? .45 + .9 * (1 - ((z - fluss(x)) / 15.5) ** 2) : boden(sx, sz) + .05, c = cos(aa), n = sin(aa);
        gl.uniformMatrix4fv(P.stadt.u.uM[0], false, new Float32Array([c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, sx, y, sz, 1])); const g = AUTOS[i % 4]; gl.bindVertexArray(g.a); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
        if (lampe > .02) { for (const q of [3.4, 5.6, 8.2]) pz(sx + n * q, y + .35, sz + c * q, .9 + q * .24, [1, .9, .7], .34 / (q * .35) * lampe, .35); pz(sx + n * 2.2, y + .7, sz + c * 2.2, 1.5, [1, .92, .75], .7 * lampe * max(0, n * -v.z[0] * -1 + c * v.z[2])); pz(sx - n * 2.2, y + .7, sz - c * 2.2, .9, [1, .1, .04], .55 * lampe); }
      });
      los(P.boden, { uKarte: T.karte, uBelag: T.belag }); gl.bindVertexArray(N_BODEN.a); gl.drawElements(gl.TRIANGLES, N_BODEN.n, gl.UNSIGNED_INT, 0);
      /* Spiegelbild im Fluss */
      if (ende < 1) { gl.frontFace(gl.CW); los(P.stadt, TS, { uM: EINS, uSpiegel: [1, WASSER], uBildDa: bildDa, uRein: ende }); gl.bindVertexArray(N_STADT.a); gl.drawElements(gl.TRIANGLES, N_STADT.n, gl.UNSIGNED_INT, 0); gl.frontFace(gl.CCW); }
      gl.disable(gl.CULL_FACE); gl.depthMask(false);
      los(P.himmel, {}, { uMitte: S.mitte, uZenit: S.zenit, uSterne: S.sterne, uSonne: S.sonne, uMondRi: norm(frueh ? [.2, .9, .4] : [.34, .27, -.9]), uSicht: [tan(fy / 2) * asp, tan(fy / 2), -ox, -oy] }); gl.bindVertexArray(leerV); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); los(P.wasser, { uKarte: T.karte }); gl.bindVertexArray(N_WASSER.a); gl.drawArrays(gl.TRIANGLES, 0, N_WASSER.n);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const wegP = frueh ? 0 : klemm((p - .765) / .08), wegS = 1 - weich(.90, .935, p);
      if (wegP > 0 && wegS > 0) { gl.bindVertexArray(N_WEG.a); los(P.weg, {}, { uWeg: wegP, uLang: wegLang, uStark: wegS }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, N_WEG.n); gl.depthFunc(gl.GREATER); setzeU(P.weg, { uStark: wegS * .16 }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, N_WEG.n); gl.depthFunc(gl.LEQUAL); }
      /* Punkte sammeln */
      const AM = [1, .55, .2];
      if (lampe > .02) stadt.lampen.forEach(([x, y, z]) => { pz(x, y, z, 1.9, AM, .55 * lampe); const n = fluss(x) - z; if (n > 0 && n < 26) pz(x + sin(t * 1.1 + x) * .12, 2 * WASSER - y + 1.2, z, 1.15, AM, .5 * lampe * wg, 4.6, 1); });
      if (laden > 0) { pz(BETRIEB.x - .1, 3.93, BETRIEB.front + .9, 7.5, [1, .5, .16], .20 * laden * wg, .42); pz(BETRIEB.x + 5.35, 2.7, BETRIEB.front + .7, 1.7, AM, .55 * laden * wg); pz(FENSTER.x, FENSTER.y, FENSTER.z + 1, 5.6, [1, .74, .45], .10 * laden * wg, .7); }
      stadt.rauch.forEach(([x, y, z, s]) => { for (let i = 0; i < 7; i++) { const a = ((t * .055 + s * 9 + i / 7) % 1), w = a * 9; pz(x + w * .9 + sin(a * 7 + s * 20) * .5, y + a * 8.5, z - w * .25, .5 + a * 2.6, S.nebel.map((c, j) => c * .7 + S.himmel[j] * .5 + .012), .34 * weich(0, .12, a) * (1 - a) , 1, 0, 1, s + i * .13); } });
      for (let i = 0; i < 16; i++) { const a = i * 2.4 + 1, r = 118 + (i % 5) * 16, x = cos(a) * r * 1.15 + sin(t * .02 + i) * 6, z = sin(a) * r * .8 - 6; if (z > 60 && abs(x) < 95) continue; pz(x, boden(x, z) + 3.5, z, 26 + (i % 4) * 7, S.nebel.map((c, j) => c * 1.15 + S.glanz[j] * .05), .30, .26, 1, 1, i * .37); }
      if (!frueh) {
        const wach = 1 - weich(.455, .5, p);
        mitbewerber.forEach(([x, z], i) => { const g = weich(0, 1, (p - .345 - i * .022) / .025) * wach; if (g > .001) { const y = boden(x, z) + 17; pz(x, y - 3, z, 4.4, [.75, .86, 1], .7 * g, 3, 1, 2); } });
        const g = weich(.725, .755, p) * wegS; if (g > .001) { const x = BETRIEB.x, z = BETRIEB.z; pz(x, 23, z, 4.2, [1, .5, .1], 1. * g, 3.4, 1, 2); }
        const sg = weich(.29, .31, p) * (1 - weich(.42, .46, p)); if (sg > 0) pz(KUNDE.x, 4.9, KUNDE.z + KUNDE.d / 2 + 1, 4, [.6, .8, 1], .7 * sg * (.8 + .2 * sin(t * 4)));
      }
      const nP = min(PMAX, punkte.length / 12); pD.set(punkte.slice(0, nP * 12)); gl.bindVertexArray(pV); gl.bindBuffer(gl.ARRAY_BUFFER, pB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pD.subarray(0, nP * 12));
      los(P.punkt, {}); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nP);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
      /* Auflösen, weichzeichnen, zusammensetzen */
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ziel.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, ziel.szene.f); gl.blitFramebuffer(0, 0, B, H, 0, 0, B, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); if (gl.invalidateFramebuffer) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      let vor = ziel.szene; ziel.r.forEach(r => { voll(P.runter, r.f, r.b, r.h, { uT: vor.t }, { uPx: [1 / vor.b, 1 / vor.h] }); vor = r; });
      const n = ziel.r.length; let auf = ziel.r[n - 1];
      for (let i = n - 2; i >= 0; i--) { const h = ziel.h[i], r = ziel.r[i]; voll(P.hoch, h.f, h.b, h.h, { uT: r.t }, { uPx: [1 / r.b, 1 / r.h], uK: .42 }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); voll(P.hoch, h.f, h.b, h.h, { uT: auf.t }, { uPx: [1 / auf.b, 1 / auf.h], uK: .62 }); gl.disable(gl.BLEND); auf = h; }
      voll(P.ende, null, B, H, { uT: ziel.szene.t, uB: ziel.h[0].t, uW: ziel.r[0].t }, { uPx: [1.6 / B, 1.6 / H], uScharf: [sm, sb, .3, su * wg], uZeit: t % 10, uBel: S.bel * misch(1, 1 / S.bel, ende), uBluete: S.bluete * wg, uVig: .55 * wg, uDunkel: dunkel, uGrund2: grund, uRein: ende });
      gl.bindVertexArray(null);
    },
    bildLaden,
    ende() { weg(ziel); ziel = null; const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }
  };
  if (opt.bild) bildLaden(opt.bild);
  return api;
}
window.Stadt = { bauen };
})();
