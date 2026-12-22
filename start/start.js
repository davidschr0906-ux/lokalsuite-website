/* LokalSuite, Startseite.
   Scrollt man durch den ersten Abschnitt, fährt die Kamera durch die 3D-Stadt (stadt.js). Das letzte Bild der Fahrt
   ist die erste Demo-Seite, sie wird nahtlos vom HTML übernommen. Im Kontaktbereich geht über derselben Stadt die Sonne auf.
   Ohne WebGL2, ohne JavaScript oder bei "Bewegung reduzieren" zeigt die Seite stattdessen Standbilder. */
(function () {
  'use strict';
  var html = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var klemme = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var glatt = function (a, b, x) { x = klemme((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var motion = html.classList.contains('motion');
  var QMIN = .55, ZU_LANGSAM = 170;           // kleinste Auflösungsstufe, ms je Testbild ab denen Standbilder besser sind

  /* ---------- Überschriften in Wörter zerlegen, damit sie einzeln angehen ---------- */
  function woerter(el) {
    var i = 0, teile = el.textContent.split(/(\s+)/); el.textContent = '';
    teile.forEach(function (t) {
      if (!t.trim()) { el.appendChild(document.createTextNode(t)); return; }
      var s = document.createElement('span'); s.className = 'wort'; s.style.setProperty('--i', i++); s.textContent = t; el.appendChild(s);
    });
    el.classList.add('licht');
  }
  var lichtTitel = $$('[data-licht]'), anTitel = $('.akt .an');
  if (motion && 'IntersectionObserver' in window) {
    lichtTitel.concat(anTitel).forEach(woerter);
    var lichtIo = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting && !(html.classList.contains('pan') && e.target.closest('.galerie'))) { e.target.classList.add('an-gehen'); lichtIo.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -14% 0px' });
    lichtTitel.forEach(function (t) { lichtIo.observe(t); });
  }

  /* ---------- Erreichbarkeit ---------- */
  function erreichbar() {
    var p = {};
    try {
      new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    } catch (e) { return; }
    var tag = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'].indexOf((p.weekday || '').slice(0, 2)), h = parseInt(p.hour, 10);
    var werktag = tag >= 1 && tag <= 5, offen = werktag && h >= 8 && h < 18;
    var text = offen ? 'Gerade erreichbar, Rückruf heute' : werktag && h < 8 ? 'Erreichbar ab 8 Uhr' : tag >= 1 && tag <= 4 ? 'Rückruf ab morgen, 8 Uhr' : 'Rückruf ab Montag, 8 Uhr';
    $$('[data-live]').forEach(function (el) { el.textContent = text; });
    $$('[data-status]').forEach(function (el) { el.classList.toggle('is-open', offen); });
  }
  erreichbar(); setInterval(erreichbar, 60000);
  $('#year').textContent = new Date().getFullYear();

  /* ---------- Menü und aktive Navigation ---------- */
  var kopf = $('.kopf'), menuBtn = $('.menu-btn');
  function menue(auf) {
    html.classList.toggle('menue-auf', auf); menuBtn.setAttribute('aria-expanded', auf ? 'true' : 'false'); menuBtn.textContent = auf ? 'Schließen' : 'Menü';
  }
  menuBtn.addEventListener('click', function () { menue(!html.classList.contains('menue-auf')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && html.classList.contains('menue-auf')) { menue(false); menuBtn.focus(); } });
  var navInd = $('.nav-ind'), navLinks = $$('.nav a');
  function zeiger(a) {
    navLinks.forEach(function (l) { l.classList.toggle('ist-hier', l === a); if (l === a) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current'); });
    navInd.style.opacity = a ? '1' : '0';
    if (a) { var rand = parseFloat(getComputedStyle(a).paddingLeft); navInd.style.width = (a.offsetWidth - 2 * rand) + 'px'; navInd.style.transform = 'translateX(' + (a.offsetLeft + rand) + 'px)'; }
  }
  if ('IntersectionObserver' in window) {
    var sicht = {}, navIo = new IntersectionObserver(function (en) {
      en.forEach(function (e) { sicht[e.target.id] = e.isIntersecting; });
      zeiger(navLinks.filter(function (a) { return sicht[a.hash.slice(1)]; })[0] || null);
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (a) { var z = $(a.hash); if (z) navIo.observe(z); });
  }

  /* ---------- Fragen ---------- */
  $$('.faq-q').forEach(function (b) {
    b.addEventListener('click', function () { b.setAttribute('aria-expanded', b.closest('.faq-item').classList.toggle('open') ? 'true' : 'false'); });
  });

  /* ---------- Preisrechner ---------- */
  var euro = function (n) { return n.toLocaleString('de-DE') + ' €'; };
  var wWeb = $('#w-web'), wPflege = $('#w-pflege'), wGoogle = $('#w-google'), zZeilen = $('#zettel-zeilen'), zJahr = $('#z-jahr'), zFuss = $('#z-fuss');
  var jahrStand = 0, jahrLauf = 0, nachricht = '', gefuellt = '';
  function rechne(sofort) {
    var web = wWeb.checked, pflege = wPflege.checked, google = wGoogle.checked;
    var einrichtung = google ? (web ? 290 : 490) : 0, einmalig = (web ? 1999 : 0) + einrichtung;
    var monat = pflege && google ? 199 : pflege ? 79 : google ? 149 : 0, jahr = einmalig + 12 * monat, zeilen = [];
    if (web) zeilen.push(['Website, einmalig', euro(1999)]);
    if (google) zeilen.push(['Google-Einrichtung, einmalig', euro(einrichtung)]);
    if (pflege && google) zeilen.push(['Pflege und Google zusammen', '12 × 199 €']);
    else if (pflege) zeilen.push(['Rundum-sorglos-Pflege', '12 × 79 €']);
    else if (google) zeilen.push(['Google-Sichtbarkeit', '12 × 149 €']);
    zZeilen.innerHTML = zeilen.length ? zeilen.map(function (z) { return '<p class="zz"><span>' + z[0] + '</span><b>' + z[1] + '</b></p>'; }).join('') : '<p class="zettel-leer">Noch nichts ausgewählt.</p>';
    zFuss.textContent = !zeilen.length ? 'Schalten Sie ein, was Sie brauchen.' : (web ? 'Zum Start zahlen Sie die Hälfte der Website an, den Rest erst nach dem Go-live.' : '') + (web && monat ? ' ' : '') + (monat ? 'Die Monatspauschale ist jeden Monat kündbar.' : '');
    $$('.posten').forEach(function (p) { p.classList.toggle('ist-an', $('input', p).checked); });
    var gewaehlt = [web && 'neue Website', pflege && 'Rundum-sorglos-Pflege', google && 'Google-Sichtbarkeit'].filter(Boolean);
    nachricht = gewaehlt.length ? 'Ich interessiere mich für: ' + gewaehlt.join(', ') + '. Im Rechner stehen dafür ' + euro(jahr) + ' im ersten Jahr.' : '';
    cancelAnimationFrame(jahrLauf);
    if (sofort || !motion) { zJahr.textContent = euro(jahr); jahrStand = jahr; if (!sofort) $('#z-ansage').textContent = 'Im ersten Jahr zusammen ' + euro(jahr); return; }
    $('#z-ansage').textContent = 'Im ersten Jahr zusammen ' + euro(jahr);
    var von = jahrStand, t0 = performance.now();
    (function zaehle(t) {
      var k = klemme((t - t0) / 600, 0, 1); jahrStand = von + (jahr - von) * (1 - Math.pow(1 - k, 4)); zJahr.textContent = euro(Math.round(jahrStand));
      if (k < 1) jahrLauf = requestAnimationFrame(zaehle);
    })(t0);
  }
  [wWeb, wPflege, wGoogle].forEach(function (w) { w.addEventListener('change', function () { rechne(false); }); });
  rechne(true);

  /* ---------- Google-Check: Beispielraster ---------- */
  var raster = $('#raster');
  [14, 9, 7, 11, 18, 8, 4, 3, 5, 12, 6, 2, 0, 2, 9, 10, 3, 1, 4, 13, 16, 8, 5, 9, 20].forEach(function (n, i) {
    var s = document.createElement('span'), x = i % 5 - 2, y = (i / 5 | 0) - 2;
    s.style.setProperty('--d', Math.hypot(x, y).toFixed(2)); s.className = !n ? 'haus' : n <= 3 ? 'gut' : n <= 8 ? 'mittel' : ''; s.textContent = n || 'Ihr Betrieb'; raster.appendChild(s);
  });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (en, io) { if (en[0].isIntersecting) { io.disconnect(); raster.classList.add('da'); } }, { threshold: .35 }).observe(raster);
  else raster.classList.add('da');

  /* ---------- Ablauf: die Seite entsteht ---------- */
  var bau = $('#bau'), bauUrl = $('#bau-url'), schritte = $$('.schritt');
  function stufe(k) {
    bau.setAttribute('data-stufe', k); bauUrl.textContent = k === 3 ? 'ihr-betrieb.de' : 'noch nicht online';
    schritte.forEach(function (s, i) { s.classList.toggle('dran', i === k); s.classList.toggle('war', i < k); });
  }
  if (motion && 'IntersectionObserver' in window) {
    stufe(0);
    new IntersectionObserver(function (en, io) { if (en[0].isIntersecting) { io.disconnect(); bau.classList.add('bau-los'); } }, { threshold: .4 }).observe(bau);
    /* Vier unsichtbare Marken auf dem Scrollweg. Ein Schritt gilt, sobald seine Marke über der Linie liegt, auch nach einem Sprung. */
    var marken = schritte.map(function (_, i) { var m = document.createElement('i'); m.className = 'bau-marke'; m.style.top = i * 64 + 'vh'; return $('#bau-weg').appendChild(m); });
    var erreicht = marken.map(function () { return false; });
    var schrittIo = new IntersectionObserver(function (en) {
      en.forEach(function (e) { erreicht[marken.indexOf(e.target)] = e.isIntersecting; }); stufe(Math.max(0, erreicht.lastIndexOf(true)));
    }, { rootMargin: '99999px 0px -75% 0px' });
    marken.forEach(function (m) { schrittIo.observe(m); });
  } else { stufe(3); }

  /* ---------- Versand über Web3Forms ----------
     Der Schlüssel darf öffentlich im Quelltext stehen, das ist so vorgesehen.
     Gesendet wird nur auf lokalsuite.de (und lokal zum Testen), nicht in Vorschauen. */
  var W3F_KEY = '738bd002-8ef0-48bc-a5f7-c734f5bc83b3', W3F_URL = 'https://api.web3forms.com/submit';
  var LIVE = /(^|\.)lokalsuite\.de$/.test(location.hostname) || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  var VORSCHAU = 'Vorschau: Hier wird nichts gesendet. Auf lokalsuite.de geht die Nachricht direkt an david@lokalsuite.de.';
  function sende(formular, betreff) {
    if (!LIVE) return Promise.reject(new Error('vorschau'));
    var fd = new FormData(formular), antwort = fd.get('email');
    fd.append('access_key', W3F_KEY); fd.append('subject', betreff); fd.append('from_name', 'lokalsuite.de'); if (antwort) fd.append('replyto', antwort);
    return fetch(W3F_URL, { method: 'POST', headers: { Accept: 'application/json' }, body: fd }).then(function (r) { return r.json(); })
      .then(function (d) { if (!d.success) throw new Error(d.message || 'Versand fehlgeschlagen'); return d; });
  }
  var mailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); };

  var form = $('#contact-form'), formBtn = $('#form-submit'), formNote = $('#form-note'), formNoteText = formNote.textContent;
  function fehler(id, errId, text) {
    var f = document.getElementById(id), e = document.getElementById(errId);
    f.closest('.field').classList.toggle('invalid', !!text); f.setAttribute('aria-invalid', text ? 'true' : 'false');
    if (text) f.setAttribute('aria-describedby', errId); else f.removeAttribute('aria-describedby');
    e.textContent = text || ''; return !text;
  }
  function pruefe() {
    var wert = function (id) { return $(id).value.trim(); }, mail = wert('#f-mail');
    var ok = fehler('f-name', 'e-name', wert('#f-name') ? '' : 'Bitte tragen Sie Ihren Namen ein.');
    ok = fehler('f-phone', 'e-phone', wert('#f-phone').replace(/\D/g, '').length >= 6 ? '' : 'Bitte tragen Sie eine Nummer ein, unter der ich Sie erreiche.') && ok;
    ok = fehler('f-mail', 'e-mail', !mail || mailOk(mail) ? '' : 'Diese E-Mail-Adresse sieht nicht vollständig aus.') && ok;
    return fehler('f-msg', 'e-msg', wert('#f-msg') ? '' : 'Ein, zwei Sätze genügen mir schon.') && ok;
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!pruefe()) { var erstes = $('[aria-invalid="true"]', form); if (erstes) erstes.focus(); return; }
    formBtn.disabled = true; formBtn.textContent = 'Wird gesendet'; formNote.classList.remove('is-warn'); formNote.textContent = formNoteText;
    sende(form, 'Neue Anfrage über lokalsuite.de')
      .then(function () { form.hidden = true; var d = $('#thanks'); d.hidden = false; $('h3', d).focus(); })
      .catch(function (err) {
        formNote.classList.add('is-warn');
        formNote.textContent = err && err.message === 'vorschau' ? VORSCHAU : 'Das hat leider nicht geklappt. Bitte rufen Sie mich kurz an: 0155 1069 2206 oder schreiben Sie an david@lokalsuite.de.';
      })
      .then(function () { formBtn.disabled = false; formBtn.textContent = 'Anfrage senden'; });
  });
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') pruefe(); });
  function vorfuellen(text) { var t = $('#f-msg'), alt = t.value.trim(); if (text && (!alt || alt === gefuellt)) { t.value = text; gefuellt = text; } }

  var wait = $('#wait-form'), waitMail = $('#w-mail'), waitNote = $('#wait-note'), waitBtn = $('#wait-submit');
  wait.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!mailOk(waitMail.value.trim())) { waitMail.setAttribute('aria-invalid', 'true'); waitNote.classList.add('is-warn'); waitNote.textContent = 'Bitte prüfen Sie die E-Mail-Adresse.'; waitMail.focus(); return; }
    waitMail.setAttribute('aria-invalid', 'false'); waitNote.classList.remove('is-warn'); waitBtn.disabled = true;
    sende(wait, 'Warteliste WhatsApp-Assistent')
      .then(function () { waitBtn.textContent = 'Eingetragen'; waitNote.textContent = 'Danke. Sie hören von mir, sobald es losgeht.'; waitMail.value = ''; })
      .catch(function (err) { waitBtn.disabled = false; waitNote.classList.add('is-warn'); waitNote.textContent = err && err.message === 'vorschau' ? VORSCHAU : 'Das hat leider nicht geklappt. Schreiben Sie mir kurz an david@lokalsuite.de.'; });
  });

  /* ---------- Spielbare Demo des Assistenten ---------- */
  var chat = $('#bot-chat'), chips = $('#bot-chips'), uhren = [];
  var spaeter = function (fn, ms) { uhren.push(setTimeout(fn, ms)); };
  function sag(ich, text) {
    var m = document.createElement('div'); m.className = 'msg ' + (ich ? 'msg--me' : 'msg--them');
    m.innerHTML = text + '<time>' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '</time>';
    chat.appendChild(m); chat.scrollTop = chat.scrollHeight;
  }
  function tippt() {
    var t = document.createElement('div'); t.className = 'typing'; t.setAttribute('aria-hidden', 'true'); t.innerHTML = '<i></i><i></i><i></i>';
    chat.appendChild(t); chat.scrollTop = chat.scrollHeight; return t;
  }
  var NOCHMAL = [{ label: 'Demo neu starten', next: 'neu' }];
  var GESPRAECH = {
    start: { bot: 'Guten Tag! Hier ist der digitale Assistent von <b>Elektro Beispiel</b>. Wie kann ich Ihnen helfen?',
      chips: [{ label: 'Termin anfragen', next: 'termin' }, { label: 'Was kostet eine Wallbox?', next: 'wallbox' }, { label: 'Ich habe einen Notfall', next: 'notfall' }] },
    termin: { ich: 'Ich hätte gern einen Termin.', bot: 'Sehr gern. Ich sehe im Kalender zwei freie Termine: <b>Donnerstag 9:00</b> oder <b>Freitag 14:00 Uhr</b>. Welcher passt Ihnen?',
      chips: [{ label: 'Do, 9:00 Uhr', next: 'fest' }, { label: 'Fr, 14:00 Uhr', next: 'fest' }] },
    fest: { ich: 'Der Termin passt mir gut.', bot: 'Wunderbar, der Termin ist eingetragen. Sie bekommen einen Tag vorher automatisch eine Erinnerung.', chips: NOCHMAL },
    wallbox: { ich: 'Was kostet ungefähr eine Wallbox mit Montage?', bot: 'Das hängt von Ihrem Hausanschluss ab. Mögen Sie mir ein Foto von Ihrem Sicherungskasten schicken? Dann kalkuliert der Chef schon vor dem Ortstermin.',
      chips: [{ label: 'Foto senden', next: 'foto' }] },
    foto: { ich: 'Foto vom Sicherungskasten gesendet', bot: 'Danke. Ich habe alles weitergegeben, Sie erhalten <b>morgen bis 10 Uhr</b> eine grobe Einschätzung. Einen schönen Abend!', chips: NOCHMAL },
    notfall: { ich: 'Ich habe einen Notfall, Stromausfall im ganzen Haus.', bot: 'Dann rufen Sie bitte direkt unsere <b>Notdienst-Nummer</b> an. Den Chef habe ich parallel schon informiert.', chips: NOCHMAL }
  };
  function zeigeChips(liste, fokus) {
    chips.innerHTML = '';
    liste.forEach(function (c, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip-btn'; b.textContent = c.label;
      b.addEventListener('click', function () { chips.innerHTML = ''; uhren.forEach(clearTimeout); uhren = []; if (c.next === 'neu') { chat.innerHTML = ''; spiele('start', true); } else spiele(c.next, true); });
      chips.appendChild(b); if (fokus && !i) b.focus({ preventScroll: true });
    });
  }
  function spiele(name, fokus) {
    var k = GESPRAECH[name];
    var los = function () { var t = tippt(); spaeter(function () { t.remove(); sag(false, k.bot); zeigeChips(k.chips, fokus); }, motion ? 1000 : 120); };
    if (k.ich) { sag(true, k.ich); spaeter(los, motion ? 500 : 80); } else los();
  }
  if (motion && 'IntersectionObserver' in window) new IntersectionObserver(function (en, io) { if (en[0].isIntersecting) { io.disconnect(); spiele('start'); } }, { threshold: .3 }).observe(chat);
  else spiele('start');

  /* ---------- Szene: Maße, Fahrt, Beispiele ---------- */
  var himmel = $('.himmel'), leinwand = $('#stadt'), fahrt = $('.fahrt'), halt = $('.halt'), galerie = $('.galerie'), band = $('#band'), kontakt = $('.kontakt'), kontaktKopf = $('.kontakt-kopf'), mbar = $('.mbar');
  var akte = $$('.akt').map(function (el) { var g = el.getAttribute('data-akt').split(',').map(Number); return { el: el, a: g[0], b: g[1], o: -1 }; });
  var nadeln = $$('.nadel'), ersteDemo = $('.demo', band), rahmen = $('.rahmen', ersteDemo), rahmenBild = $('img', rahmen), ersteExtras = [$('.handy', ersteDemo), $('.demo-text', ersteDemo)];
  var galerieKopf = $('.galerie-kopf'), galerieTitel = $('.h2', galerieKopf), galerieText = $('.lead', galerieKopf), tippen = $('#tippen'), suchtext = tippen.textContent;
  var breit = window.matchMedia('(min-width: 961px) and (min-aspect-ratio: 1/1)'), feineMaus = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var M = {}, stadt = null, szene = html.classList.contains('szene'), pan = false, lenis = null;

  function messen() {
    var vw = html.clientWidth, y = window.scrollY, oben = function (el) { return el.getBoundingClientRect().top + y; };
    pan = szene && breit.matches; html.classList.toggle('pan', pan);
    M.vw = vw; M.vh = halt.clientHeight && szene ? halt.clientHeight : window.innerHeight;
    if (pan) {
      rahmen.style.transform = ''; band.style.transform = '';
      var hr = $('.galerie-halt').getBoundingClientRect(), b = rahmenBild.getBoundingClientRect(), r = rahmen.getBoundingClientRect();
      M.bw = b.width; M.bh = b.height; M.cx = b.left + b.width / 2 - hr.left; M.cy = b.top + b.height / 2 - hr.top;
      rahmen.style.transformOrigin = (b.left + b.width / 2 - r.left) + 'px ' + (b.top + b.height / 2 - r.top) + 'px';
      M.k0 = Math.max(vw / b.width, M.vh / b.height) / .985;
      M.weg = Math.max(0, band.scrollWidth - vw); M.schrumpf = M.vh * .95; M.ruhe = M.vh * .22;
      galerie.style.height = Math.round(M.vh + M.schrumpf + M.ruhe + M.weg + M.vh * .25) + 'px';
      M.demos = $$('.demo', band).map(function (d) { return klemme(d.offsetLeft + d.offsetWidth / 2 - vw / 2, 0, M.weg); });
    } else if (galerie.style.height) {
      galerie.style.height = ''; galerieTitel.classList.add('an-gehen'); rahmen.style.transform = ''; band.style.transform = '';
      [galerieTitel, galerieText].concat(ersteExtras, $$('.demo', band)).forEach(function (el) { el.style.opacity = ''; el.style.transform = ''; });
    }
    M.fahrt = oben(fahrt); M.strecke = fahrt.offsetHeight - M.vh; M.galerie = oben(galerie); M.galerieEnde = M.galerie + galerie.offsetHeight;
    M.kontakt = oben(kontakt); M.kontaktEnde = M.kontakt + kontakt.offsetHeight; M.kontaktZiel = oben(kontaktKopf) - kopf.offsetHeight - M.vh * .07;
    M.himmelW = himmel.clientWidth; M.himmelH = himmel.clientHeight; groesse(); neu = true;
  }

  /* ---------- 3D-Stadt laden, Auflösung an das Gerät anpassen ---------- */
  var q = 1, qVorher = 1, qFest = false, emaVorher = 0, ema = 0, proben = 0, neu = true;
  function groesse() {
    if (!stadt) return;
    var d = Math.min(window.devicePixelRatio || 1, 1.5) * q, zuviel = Math.sqrt(2.6e6 / (M.himmelW * d * M.himmelH * d)); if (zuviel < 1) d *= zuviel;
    stadt.groesse(M.himmelW, M.himmelH, d);
  }
  function aufgeben() {           // Gerät zu schwach oder kein WebGL2: Standbilder statt Kamerafahrt
    if (!szene) return;
    var teil = $$('main > section').filter(function (x) { return x.getBoundingClientRect().bottom > 120; })[0], stelle = teil ? teil.getBoundingClientRect() : null;   // Leseposition merken, die Seite wird kürzer
    szene = false; html.classList.remove('szene'); leinwand.classList.remove('da');
    if (stadt) { try { stadt.ende(); } catch (e) { } stadt = null; }
    halt.style.removeProperty('--schleier'); akte.forEach(function (a) { a.el.style.opacity = a.el.style.visibility = a.el.style.transform = ''; }); galerie.classList.remove('offen');
    galerieTitel.classList.add('an-gehen'); if (anTitel) anTitel.classList.add('an-gehen'); if (tippen) tippen.textContent = suchtext; messen();
    if (teil && window.scrollY > 4) { var neuTeil = teil.getBoundingClientRect(); gehe(neuTeil.top + window.scrollY - (stelle.top > 0 ? stelle.top : stelle.top / stelle.height * neuTeil.height), true); }
  }
  function stadtBauen() {
    if (!szene || stadt) return;
    try { stadt = window.Stadt ? Stadt.bauen(leinwand, { bild: 'start/elektro.webp' }) : null; } catch (e) { stadt = null; }
    if (!stadt) { aufgeben(); return; }
    leinwand.addEventListener('webglcontextlost', function (e) { e.preventDefault(); aufgeben(); });
    groesse();
    var pix = new Uint8Array(4), probe = function () { var t = performance.now(); stadt.zeichne({ p: 0, t: 1 }); stadt.gl.readPixels(0, 0, 1, 1, stadt.gl.RGBA, stadt.gl.UNSIGNED_BYTE, pix); return performance.now() - t; };
    probe(); var ms = Math.min(probe(), probe());
    if (ms > 45) { q = QMIN; groesse(); ms = probe(); if (ms > ZU_LANGSAM) { aufgeben(); return; } }
    neu = true; requestAnimationFrame(function () { leinwand.classList.add('da'); });
  }
  function anpassen(dt) {         // nur während durchgehender Bewegung gemessen
    if (qFest || dt > 250) return; ema = ema ? ema * .9 + dt * .1 : dt; if (++proben < 28) return; proben = 0;
    if (ema < 21) return;
    if (emaVorher && ema > emaVorher * .93) { q = qVorher; qFest = true; groesse(); return; }   // kleiner hat nichts gebracht
    if (q <= QMIN) { qFest = true; return; }
    emaVorher = ema; ema = 0; qVorher = q; q = Math.max(QMIN, q * .8); groesse();
  }

  /* ---------- Akte, Nadeln, Suchfeld ---------- */
  function spieleFahrt(p) {
    var schleier = 0;
    akte.forEach(function (a) {
      var o = (a.a < 0 ? 1 : glatt(a.a, a.a + .02, p)) * (1 - glatt(a.b - .018, a.b, p));
      if (o > schleier) schleier = o;
      if (Math.abs(o - a.o) < .002 && o !== 0 && o !== 1) return;
      if (o === a.o) return; a.o = o;
      a.el.style.opacity = o; a.el.style.visibility = o > .01 ? 'visible' : 'hidden';
      var dy = a.a >= 0 && p < (a.a + a.b) / 2 ? (1 - o) * 26 : (1 - o) * -26;
      a.el.style.transform = (pan ? 'translateY(calc(-50% + ' + dy.toFixed(1) + 'px))' : 'translateY(' + dy.toFixed(1) + 'px)');
    });
    halt.style.setProperty('--schleier', schleier.toFixed(3));
    var n = Math.round(klemme((p - .292) / .055, 0, 1) * suchtext.length), t = suchtext.slice(0, n); if (tippen.textContent !== t) tippen.textContent = t;
    if (anTitel) anTitel.classList.toggle('an-gehen', p > .628);
  }
  var feder = function (x) { x = klemme(x, 0, 1); return x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2); };
  function setzeNadeln(p) {
    var ort = stadt.orte;
    nadeln.forEach(function (n, i) {
      var ich = i === 3, ab = ich ? .728 : [.345, .367, .389][i], bis = ich ? .905 : .5;
      var g = feder((p - ab) / .022) * (1 - glatt(bis - .02, bis, p));
      if (g <= .01) { if (n._an) { n.style.opacity = 0; n._an = false; } return; }
      var m = ich ? [ort.BETRIEB.x, 23, ort.BETRIEB.z] : [ort.MITBEWERBER[i][0], 24, ort.MITBEWERBER[i][1]];
      var w = stadt.wo(m); if (!w) { n.style.opacity = 0; n._an = false; return; }
      n._an = true; n.style.opacity = Math.min(1, g * 1.5); n.style.transform = 'translate3d(' + (w[0] * M.himmelW).toFixed(1) + 'px,' + (w[1] * M.himmelH).toFixed(1) + 'px,0) scale(' + g.toFixed(3) + ')';
    });
  }

  /* ---------- Beispiele: Bild schrumpft ins Browserfenster, danach seitlich weiter ---------- */
  var letzteGalerie = '';
  function spieleGalerie(y) {
    var g = y - M.galerie, offen = g >= -.5; galerie.classList.toggle('offen', offen); if (!offen) { letzteGalerie = ''; return false; }
    var e = klemme(g / M.schrumpf, 0, 1), x = -klemme(g - M.schrumpf - M.ruhe, 0, M.weg), marke = e.toFixed(4) + '|' + x.toFixed(1); if (marke === letzteGalerie) return true; letzteGalerie = marke;
    var k = e * e * (3 - 2 * e), s = Math.exp(Math.log(M.k0) * (1 - k)), f = (s - 1) / (M.k0 - 1 || 1);
    rahmen.style.transform = e < 1 ? 'translate3d(' + ((M.vw / 2 - M.cx) * f).toFixed(2) + 'px,' + ((M.vh / 2 - M.cy) * f).toFixed(2) + 'px,0) scale(' + s.toFixed(4) + ')' : '';
    band.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
    var spaet = glatt(.72, .98, e);
    ersteExtras.forEach(function (el) { el.style.opacity = spaet; }); galerieText.style.opacity = spaet; galerieTitel.style.opacity = e > .6 ? 1 : 0; galerieTitel.classList.toggle('an-gehen', e > .66);
    $$('.demo', band).slice(1).forEach(function (d) { d.style.opacity = spaet; });
    return true;
  }

  /* ---------- Takt ---------- */
  var weich = 0, mx = 0, my = 0, zx = 0, zy = 0, zuletzt = 0, gemalt = 0, rang = 0, morgenIst = 0, erster = true;
  if (feineMaus) window.addEventListener('pointermove', function (e) { zx = e.clientX / window.innerWidth * 2 - 1; zy = e.clientY / window.innerHeight * 2 - 1; }, { passive: true });
  function takt(jetzt) {
    requestAnimationFrame(takt);
    var dt = Math.min(200, jetzt - zuletzt); zuletzt = jetzt; if (lenis) lenis.raf(jetzt);
    var y = window.scrollY, nah = 1 - Math.exp(-dt / (lenis && feineMaus ? 45 : 95)), sprung = Math.abs(y - weich) > M.vh * 6;
    weich = erster || sprung || Math.abs(y - weich) < .3 ? y : weich + (y - weich) * nah; erster = false;
    kopf.classList.toggle('fest', szene ? y > M.fahrt + M.strecke * (pan ? .945 : .985) && !(y > M.kontakt - kopf.offsetHeight && y < M.kontaktZiel + M.vh * .1) : y > 8);
    mbar.classList.toggle('da', y > M.vh * .6 && y < M.kontakt + M.vh * .2);
    if (!szene) return;
    var inFahrt = y < M.fahrt + M.strecke + M.vh, imKontakt = y + M.vh > M.kontakt && y < M.kontaktEnde, p = klemme((weich - M.fahrt) / M.strecke, 0, 1), offen = false;
    if (pan) { if (weich > M.galerie - M.vh && y < M.galerieEnde) offen = spieleGalerie(weich); else if (y < M.galerie) galerie.classList.remove('offen'); else offen = true; }
    if (inFahrt && !offen) spieleFahrt(p);
    if (!stadt || document.hidden) return;
    var malen = (inFahrt && !offen) || imKontakt; leinwand.style.visibility = malen ? '' : 'hidden'; if (!malen) { rang = 0; return; }
    mx += (zx - mx) * Math.min(1, dt / 220); my += (zy - my) * Math.min(1, dt / 220);
    var bewegt = neu || Math.abs(y - weich) > .3 || y !== takt.y || Math.abs(zx - mx) + Math.abs(zy - my) > .01; takt.y = y;
    if (!bewegt && jetzt - gemalt < 31) return;
    if (bewegt && rang++ > 2) anpassen(jetzt - gemalt); else if (!bewegt) rang = 0;
    gemalt = jetzt; neu = false;
    if (imKontakt) {
      var ziel = klemme((y - (M.kontakt - M.vh * .6)) / (M.kontaktZiel - (M.kontakt - M.vh * .6)), 0, 1); morgenIst += (ziel - morgenIst) * Math.min(1, dt / 260); if (Math.abs(ziel - morgenIst) > .002) neu = true;
      stadt.zeichne({ p: 0, morgen: morgenIst, t: jetzt / 1000, mx: mx, my: my });
    } else {
      var dunkel = pan ? 0 : glatt(.925, .975, p);          // hochkant passt der Bildschirm der Demo nicht, dort blendet die Fahrt aus
      stadt.zeichne({ p: pan ? p : Math.min(p, .965), morgen: -1, t: jetzt / 1000, mx: mx, my: my, dunkel: dunkel }); setzeNadeln(p);
    }
  }

  /* ---------- Ankerlinks ---------- */
  function zielVon(hash, zumFormular) {
    if (hash === '#top') return 0;
    if (hash === '#kontakt') return zumFormular ? $('#anfrage').getBoundingClientRect().top + window.scrollY - kopf.offsetHeight - 20 : szene ? M.kontaktZiel : M.kontakt;
    if (hash === '#beispiele' && pan) return M.galerie + M.schrumpf + M.ruhe * .5;
    var el = document.getElementById(hash.slice(1)); if (!el) return null;
    var platz = el.classList.contains('teil') ? Math.max(0, parseFloat(getComputedStyle(el).paddingTop) - kopf.offsetHeight - 40) : hash === '#google-check' || hash === '#ueber-mich' ? 0 : -kopf.offsetHeight * .2;
    return el.getBoundingClientRect().top + window.scrollY + platz;
  }
  function gehe(y, sofort) {
    if (lenis) lenis.resize();          // sonst rechnet Lenis noch mit der alten Seitenhöhe
    if (lenis && !sofort) { var weite = Math.abs(y - window.scrollY) / M.vh; lenis.scrollTo(y, { duration: klemme(.7 + weite * .22, .9, 2.6), easing: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } }); }
    else if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo({ top: y, behavior: 'auto' });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a || e.metaKey || e.ctrlKey) return;
    if (a.id === 'z-anfrage') vorfuellen(nachricht); else if (a.hasAttribute('data-topic')) vorfuellen(a.getAttribute('data-topic'));
    menue(false); var hash = a.getAttribute('href'); if (hash === '#main') return;
    var y = zielVon(hash, a.hasAttribute('data-zum-formular')); if (y === null) return;
    e.preventDefault(); gehe(y); if (hash !== location.hash) try { history.pushState(null, '', hash === '#top' ? location.pathname + location.search : hash); } catch (x) { }
    if (a.hasAttribute('data-zum-formular')) $('#f-name').focus({ preventScroll: true });
  });
  band.addEventListener('focusin', function (e) {
    var i = $$('.demo', band).indexOf(e.target.closest('.demo')); if (pan && i >= 0 && e.target.matches(':focus-visible')) gehe(M.galerie + M.schrumpf + M.ruhe + M.demos[i]);
  });

  /* ---------- Start ---------- */
  if (motion && window.Lenis) lenis = new Lenis({ lerp: .11 });
  messen();
  var messTakt = 0, spaeterMessen = function () { clearTimeout(messTakt); messTakt = setTimeout(messen, 120); };
  window.addEventListener('resize', spaeterMessen); if (window.ResizeObserver) new ResizeObserver(spaeterMessen).observe($('main'));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(messen);
  if (location.hash.length > 1) {      // direkt zum Abschnitt, nach dem Laden der Schrift noch einmal genau
    var selbst = false, anker = function () { if (selbst) return; messen(); var y = zielVon(location.hash, false); if (y !== null) gehe(y, true); };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (n) { window.addEventListener(n, function () { selbst = true; }, { once: true, passive: true }); });
    requestAnimationFrame(anker); window.addEventListener('load', function () { setTimeout(anker, 60); });
  }
  requestAnimationFrame(takt);
  var ruhig = window.requestIdleCallback || function (f) { setTimeout(f, 200); };
  var bauen = function () { ruhig(stadtBauen, { timeout: 900 }); };
  if (document.readyState === 'complete') bauen(); else window.addEventListener('load', bauen);
})();
