// Tráiler de La Piedra Autista y Dragones: todo se dibuja en función del tiempo t (segundos). 120 pulsos por minuto: un pulso = 0,5 s.
const W = 1080, H = 1920, DUR = 50, cv = document.createElement('canvas'); cv.width = W; cv.height = H; document.body.append(cv);
const c = cv.getContext('2d', { alpha: false });
const AM = '#FFC91F', NE = '#1E1B12', ARENA = '#FFF3CC', ARENA2 = '#FBE7A8', NOCHE = '#12151C', PANEL = '#1C212B', BRILLO = '#262D3A', AMBAR = '#E3A857', HUESO = '#ECE7DC', LOBO = '#0F1328', CIELO = '#1B2050', VERDE = '#2B6E33';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), p = (t, a, d) => cl((t - a) / d), mix = (a, b, k) => a + (b - a) * k;
const sal = k => 1 - (1 - k) ** 3, ent = k => k ** 3, io = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, reb = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const con = f => { c.save(); f(); c.restore(); };
const caja = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const letra = (s, tam, peso = 'g') => { c.font = peso === 'g' ? `${tam}px "Segoe UI Black"` : peso === 's' ? `700 ${tam}px Georgia` : peso === 'm' ? `600 ${tam}px "Segoe UI"` : `400 ${tam}px "Segoe UI"`; return c.measureText(s).width; };
const poli = (l, col) => { c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); if (col) { c.fillStyle = col; c.fill(); } };
const redondo = (x, y, r, col) => { if (r <= 0) return; c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const centrado = (tx, x, y, tam, col, q = 'g') => { letra(tx, tam, q); c.textAlign = 'center'; c.fillStyle = col; c.fillText(tx, x, y); c.textAlign = 'left'; };
/** Cambio de escena: un círculo del color nuevo que crece. */
const tapa = (t, t0, col, x = 540, y = 960) => { const k = sal(p(t, t0, .45)); if (k > 0) redondo(x, y, k * 1300, col); };

/* ---------- Dibujos de las apps ---------- */
/** La piedra del ícono. x, y = punto de apoyo. */
function piedra(x, y, tam, giro = 0, ex = 1, ey = 1) {
  con(() => { c.translate(x, y); c.rotate(giro); c.scale(tam / 50 * ex, tam / 50 * ey); c.translate(-54, -76);
    poli([[34,70],[29,56],[38,40],[54,33],[70,38],[79,54],[76,70],[62,76],[42,76]], NE); poli([[38,40],[54,33],[58,48],[44,54]], '#4A4433'); poli([[58,48],[70,38],[79,54],[66,62]], '#35301F'); });
}
/** Las piedras chatas del Arcade. x, y = esquina de arriba a la izquierda. */
const TONOS = [[NE, '#4A4433', '#35301F'], ['#3B3522', '#665D42', '#2C2716'], ['#5A5038', '#857853', '#463E2A']], ORO = ['#F2B705', '#FFDD6B', '#C98F00'];
const azar = (s, n) => { const x = Math.sin(s * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
function chata(x, y, w, h, s, oro = false) {
  const t = oro ? ORO : TONOS[s % 3], u = n => Math.min(w * .2, h * (.12 + .22 * azar(s, n))), [ai, bi, ad, bd] = [u(1), u(2), u(3), u(4)], mi = h * (.4 + .25 * azar(s, 5)), md = h * (.4 + .25 * azar(s, 6)), c1 = w * (.34 + .14 * azar(s, 7)), c2 = w * (.6 + .14 * azar(s, 8));
  con(() => { c.translate(x, y); poli([[ai, 0], [w - ad, 0], [w, md], [w - bd, h], [bi, h], [0, mi]], t[0]); poli([[ai, 0], [c1, 0], [c1 * .86, h * .52], [0, mi]], t[1]); poli([[c2, h * .3], [w - ad, 0], [w, md], [c2 + (w - c2) * .35, h * .78]], t[2]); });
}
const LOBOS = [['8,4 18,14 30,14 40,4 42,24 36,34 24,46 12,34 6,24', '#B4452F'], ['8,4 18,14 24,28 12,24 6,24', '#D8644A'], ['24,46 18,36 24,32 30,36', '#D8644A'], ['13,22 20,25 15,27', AM], ['35,22 28,25 33,27', AM], ['21,38 27,38 24,42', LOBO]].map(([l, col]) => [l.split(' ').map(q => q.split(',').map(Number)), col]);
const lobo = (x, y, lado, a = 1) => con(() => { c.globalAlpha = a; c.translate(x - lado / 2, y - lado / 2); c.scale(lado / 48, lado / 48); LOBOS.forEach(([l, col]) => poli(l, col)); });
const ESTRELLAS = [[24, 30, 2], [62, 62, 1.5], [96, 22, 1.5], [142, 44, 2.2], [178, 18, 1.4], [214, 52, 1.6], [252, 26, 2], [286, 70, 1.4], [40, 92, 1.3], [120, 80, 1.3], [372, 88, 1.5], [330, 40, 1.6], [350, 120, 1.4], [80, 130, 1.5], [200, 110, 1.3], [300, 150, 1.6]];
/** El pueblo de noche, a pantalla completa. */
function pueblo(t, t0) {
  c.fillStyle = CIELO; c.fillRect(-40, -40, W + 80, H + 80); const e = W / 390;
  ESTRELLAS.forEach(([x, y, r], i) => con(() => { c.globalAlpha = .45 + .4 * Math.sin(t * 3 + i * 2); const X = x * e, Y = y * 4.3 + 40, R = r * e * 1.3; poli([[X, Y - R], [X + R, Y], [X, Y + R], [X - R, Y]], '#C9CEEA'); }));
  const l = sal(p(t, t0 + .2, 1.1)), ly = mix(1500, 700, l); redondo(790, ly, 150, AM); con(() => { c.translate(790 - 150, ly - 150); c.scale(300 / 52, 300 / 52); poli([[12,14],[22,10],[26,20],[17,25]], '#E0AC10'); poli([[30,30],[40,27],[42,37],[33,41]], '#E0AC10'); });
  const b = 1440; con(() => { c.translate(0, b); c.scale(e, e); poli([[-60,200],[-60,-38],[20,-78],[70,-46],[132,-90],[190,-42],[250,-72],[318,-38],[372,-66],[450,-30],[450,200]], '#262B5E'); poli([[-60,200],[-60,-14],[60,-26],[200,-16],[330,-28],[450,-12],[450,200]], LOBO); });
  for (let i = 0; i < 6; i++) { const a = 128, x = 96 + i * 150, y = b + 20 - (i * 7 % 3) * 26, k = reb(p(t, t0 + .3 + i * .08, .45)), viva = !(i === 3 && t > t0 + 1.9); if (k <= 0) continue; con(() => { c.translate(0, (1 - k) * 420); poli([[x, y], [x + a / 2, y - a * .62], [x + a, y], [x + a, y + 260], [x, y + 260]], viva ? '#2A3262' : '#1A1F3D'); c.fillStyle = viva ? AM : '#0C0F20'; c.fillRect(x + a * .34, y + a * .14, a * .32, a * .36); }); }
  c.fillStyle = LOBO; c.fillRect(-40, b + 190, W + 80, 400);
}
const BORDE = Array.from({ length: 6 }, (_, i) => [Math.sin(i * Math.PI / 3), -Math.cos(i * Math.PI / 3)]), CARA = [[0, -.56], [.5, .3], [-.5, .3]], ARISTAS = [[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]];
function d20(x, y, r, g, n, col = AMBAR) {
  con(() => { c.translate(x, y); c.rotate(g); const v = BORDE.map(([a, b]) => [a * r, b * r]), f = CARA.map(([a, b]) => [a * r, b * r]); c.strokeStyle = AMBAR; c.lineWidth = r * .05; c.lineJoin = c.lineCap = 'round'; poli(v, PANEL); c.stroke(); poli(f, BRILLO); c.stroke(); c.beginPath(); for (const [a, b] of ARISTAS) { c.moveTo(...v[a]); c.lineTo(...f[b]); } c.stroke(); centrado(n, 0, r * .16, r * .4, col, 'g'); });
}

/* ---------- Títulos y celular ---------- */
function titulo(lineas, t, t0, t1, col, { tam = 118, y = 150, peso = 'g', paso = .125 } = {}) {
  let n = 0; const s = ent(p(t, t1 - .25, .25)); if (t < t0 || t >= t1) return;
  lineas.forEach((l, i) => { letra(l, tam, peso); let x = 80; for (const pal of l.split(' ')) { const k = p(t, t0 + n++ * paso, .35), an = c.measureText(pal + ' ').width; con(() => { c.globalAlpha = cl(k * 4) * (1 - s); c.translate(x - s * 260, y + (i + 1) * tam * 1.04 + (1 - sal(k)) * 90); c.fillStyle = col; letra(pal, tam, peso); c.fillText(pal, 0, 0); }); x += an; } });
}
const TW = 800, TH = TW * 844 / 390, K = TW / 390;   // las capturas se miden en puntos: 390 x 844
function telefono(pant, { x = 540, y = 480, giro = 0, zoom = 1, foco = [195, 0], encima, marco = '#0c0b08' } = {}) {
  con(() => { c.translate(x, y); c.rotate(giro); const fx = foco[0] * K - TW / 2, fy = foco[1] * K; c.translate(0, fy); c.scale(zoom, zoom); c.translate(-TW / 2 - fx * (zoom > 1 ? 1 - 1 / zoom : 0), -fy);
    con(() => { c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 70; c.shadowOffsetY = 34; c.fillStyle = marco; caja(-20, -20, TW + 40, TH + 40, 84); c.fill(); });
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 3; caja(-18, -18, TW + 36, TH + 36, 82); c.stroke();
    con(() => { caja(0, 0, TW, TH, 64); c.clip(); c.fillStyle = '#fff'; c.fillRect(0, 0, TW, TH); pant(); encima?.(); }); });
}
/** Las pantallas se corren de costado: [[segundo, imagen], …]. Con «funde», la imagen se cambia en el lugar. */
const pantallas = (t, l) => { let n = 0; l.forEach(([a], i) => { if (t >= a) n = i; }); const [a, im, funde] = l[n], k = n ? io(p(t, a, funde ? .13 : .35)) : 1; if (k < 1) c.drawImage(l[n - 1][1], funde ? 0 : -k * TW * .35, 0, TW, TH); con(() => { if (funde) c.globalAlpha = k; c.drawImage(im, funde ? 0 : (1 - k) * TW, 0, TW, TH); }); };
const toque = (t, t0, x, y, col = '30,27,18') => { const k = p(t, t0, .5); if (k <= 0 || k >= 1) return; redondo(x * K, y * K, 26 + 110 * sal(k), `rgba(${col},${.35 * (1 - k)})`); };
const resalta = (t, t0, t1, x, y, w, h, col) => { const k = p(t, t0, .3), s = p(t, t1, .25); if (k <= 0 || s >= 1) return; const g = (1 - reb(k)) * 40; con(() => { c.globalAlpha = (1 - s) * cl(k * 3); c.strokeStyle = col; c.lineWidth = 10; caja(x * K - g, y * K - g, w * K + 2 * g, h * K + 2 * g, 34); c.stroke(); }); };
const vaiven = t => Math.sin(t * .9) * .012;

/* ---------- 1. Apertura: una torre de piedras (0 a 5) ---------- */
const PISAN = [.5, 1, 1.5, 2, 2.5], BASE = 1660;
function apertura(t) {
  c.fillStyle = AM; c.fillRect(-40, -40, W + 80, H + 80); const s = ent(p(t, 4.7, .35)); c.fillStyle = 'rgba(30,27,18,.16)'; c.beginPath(); c.ellipse(540, BASE + 4, 400 * p(t, .3, .3), 34, 0, 0, 7); c.fill();
  PISAN.forEach((a, i) => { const w = [700, 610, 520, 420, 320][i], h = 150, k = p(t, a - .5, .5), y = mix(i ? -300 : 700, BASE - (i + 1) * h, ent(k)), g = p(t, a, .4), ap = k >= 1 ? 1 - .22 * Math.exp(-g * 5) * Math.cos(g * 13) : 1; if (k <= 0 && i) return;
    con(() => { c.translate(540 + [0, 26, -22, 16, 0][i], y + h + s * 900); c.rotate((1 - k) * (i % 2 ? .35 : -.35)); c.scale(2 - ap, ap); chata(-w / 2, -h, w, h, i + 1, i === 4); }); });
  if (t >= 2.5 && t < 3.4) for (let i = 0; i < 16; i++) { const v = t - 2.5, an = -Math.PI * (i + .5) / 16, d = 700 + (i * 53 % 7) * 120; con(() => { c.globalAlpha = 1 - v / .9; c.fillStyle = i % 2 ? NE : '#C98F00'; c.translate(540 + Math.cos(an) * d * v, 920 + Math.sin(an) * d * v + 1300 * v * v); c.rotate(v * 9 + i); c.fillRect(-13, -13, 26, 26); }); }
  if (t < 2.95) { const f = p(t, 2.7, .25); con(() => { c.globalAlpha = 1 - f; c.translate(0, -f * 120); c.fillStyle = NE; letra('Che, grupo:', 130); c.fillText('Che, grupo:', 80, 290); }); titulo(['', 'hay novedades.'], t, 1, 2.95, NE, { tam: 118, y: 175 }); }
  const pal = (tx, t0, y, tam) => { const k = p(t, t0, .2); if (k <= 0) return; con(() => { c.translate(540, y - s * 900); const e = mix(1.8, 1, sal(k)); c.scale(e, e); c.globalAlpha = cl(k * 3); centrado(tx, 0, 0, tam, NE); }); };
  pal('LA PIEDRA', 3, 430, 178); pal('AUTISTA', 3.5, 660, 226);
}

/* ---------- 2. La juntada y las fotos (5 a 14) ---------- */
function juntada(t, I) {
  c.fillStyle = AM; c.fillRect(-40, -40, W + 80, H + 80);
  const e = reb(p(t, 5.05, .7)), s = ent(p(t, 13.7, .35));
  const zoom = 1 + .12 * (io(p(t, 7.5, .4)) - io(p(t, 8.2, .3))) + .1 * io(p(t, 12.5, .5));
  telefono(() => pantallas(t, [[0, I.antes], [6.5, I.encurso, true], [8.25, I.elegir], [9, I.subiendo], [10.75, I.subidas, true], [11.25, I.album], [12.5, I.foto]]), { y: mix(2050, 480, Math.min(1, e)) + s * 1700, giro: vaiven(t) + (1 - e) * .12, zoom, foco: [195, 0],
    encima: () => { resalta(t, 6.6, 7.45, 16, 70, 358, 252, NE); toque(t, 7.95, 195, 290, '255,201,31'); toque(t, 8.75, 195, 378); toque(t, 11.05, 335, 225); toque(t, 12.3, 326, 385); } });
  // las fotos entran volando al celular
  if (t > 9 && t < 11) [[0, 170, 1010, -.2], [1, 905, 860, .16], [2, 190, 1540, .14], [4, 900, 1480, -.13], [5, 540, 1720, .06], [3, 540, 1180, -.05]].forEach(([n, x, y, g], i) => { const k = p(t, 9.1 + i * .125, .35), q = ent(p(t, 10 + i * .1, .4)); if (k <= 0 || q >= 1) return;
    con(() => { c.translate(mix(mix(x < 540 ? -400 : x > 540 ? 1480 : 540, x, sal(k)), 540, q), mix(mix(i > 3 ? 2300 : y, y, sal(k)), 850, q)); c.rotate(mix(g * 3, g, sal(k)) * (1 - q)); const z = mix(1, .12, q); c.scale(z, z); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 34; c.shadowOffsetY = 14; c.fillStyle = '#fff'; caja(-230, -190, 460, 400, 12); c.fill(); c.shadowColor = 'transparent'; c.drawImage(I['f' + n], -208, -168, 416, 312); }); });
  titulo(['Llegó', 'la hora.'], t, 5.1, 7.45, NE); titulo(['Sacá', 'la cámara.'], t, 7.5, 9, NE); titulo(['Subí', 'las fotos.'], t, 9.05, 11.2, NE); titulo(['El álbum es', 'del grupo.'], t, 11.25, 14, NE);
}

/* ---------- 3. El Arcade (14 a 28) ---------- */
const etiqueta = (t, t0, tx, col, fondo) => { const k = reb(p(t, t0, .3)); if (k <= 0) return; con(() => { letra(tx, 92); const w = c.measureText(tx).width + 90; c.translate(80 + w / 2, 240); c.rotate(-.03); c.scale(k, k); c.fillStyle = fondo; caja(-w / 2, -82, w, 150, 40); c.fill(); centrado(tx, 0, 26, 92, col); }); };
function arcade(t, I) {
  if (t < 15.6) { c.fillStyle = NE; c.fillRect(-40, -40, W + 80, H + 80); const k = p(t, 14.1, .22);
    for (let i = 0; i < 9; i++) { const q = p(t, 14.1 + i * .03, .5); con(() => { c.globalAlpha = .9; const an = i / 9 * 6.283 + .2, d = 330 + 420 * sal(q); c.translate(540 + Math.cos(an) * d, 930 + Math.sin(an) * d * 1.25); c.rotate(an + t * 1.5); chata(-70, -36, 140, 72, i + 1, i % 3 === 0); }); }
    con(() => { c.translate(540, 960); const e = mix(2.4, 1, sal(k)); c.scale(e, e); c.rotate(-.05); c.globalAlpha = cl(k * 3); centrado('ARCADE', 0, 0, 230, AM); }); const q = p(t, 14.6, .3); con(() => { c.globalAlpha = q; centrado('Cuatro juegos. Una tabla.', 540, 1130 + (1 - sal(q)) * 40, 66, ARENA, 'm'); }); return; }
  if (t < 18) { // Reflejos
    const ya = t >= 16.75, dio = t >= 17; c.fillStyle = ya && t < 17.25 ? AM : '#6B6045'; c.fillRect(-40, -40, W + 80, H + 80); const s = dio ? 1 + .1 * Math.exp(-(t - 17) * 9) : 1 + .015 * Math.sin(t * 9); piedra(540, 1090, 420, 0, s, s); const oscuro = ya && t < 17.25;
    centrado(!ya ? 'Esperá…' : t < 17.25 ? '¡Tocá!' : '216 ms', 540, 1330, ya ? 170 : 130, oscuro ? NE : '#fff'); if (dio && t < 17.6) { const k = p(t, 17, .5); redondo(540, 960, 60 + 380 * sal(k), `rgba(30,27,18,${.3 * (1 - k)})`); }
    ['208', '231', '216', '–', '–'].forEach((x, i) => con(() => { c.strokeStyle = oscuro ? NE : ARENA2; c.lineWidth = 5; caja(80 + i * 190, 1560, 160, 104, 26); c.stroke(); centrado(i === 2 && t < 17.25 ? '–' : x, 160 + i * 190, 1628, 46, oscuro ? NE : '#fff', 'm'); }));
    etiqueta(t, 15.65, 'Reflejos', NE, oscuro ? '#fff' : AM); return; }
  if (t < 20.5) { // Viborita
    c.fillStyle = '#fff'; c.fillRect(-40, -40, W + 80, H + 80); const L = 92, X = 34, Y = 500; for (let i = 0; i < 11; i++) for (let j = 0; j < 12; j++) { c.fillStyle = (i + j) % 2 ? ARENA : ARENA2; c.fillRect(X + i * L, Y + j * L, L + 1, L + 1); }
    const R = []; for (const [x0, y0, x1, y1] of [[-6, 8, 3, 8], [3, 7, 3, 3], [4, 3, 8, 3], [8, 4, 8, 7], [7, 7, 6, 7], [6, 8, 6, 10], [7, 10, 14, 10]]) { const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0); let x = x0, y = y0; for (;;) { R.push([x, y]); if (x === x1 && y === y1) break; x += dx; y += dy; } }
    const av = (t - 18) * 10.3 + 6, com = [[14, [3, 3]], [22, [8, 6]], [27, [6, 9]]]; let pts = 11; com.forEach(([n]) => { if (av >= n) pts++; }); const largo = 5 + (pts - 11) * 1.4, en = q => { const i = Math.floor(q), f = q - i, a = R[cl(i, 0, R.length - 1)], b = R[cl(i + 1, 0, R.length - 1)]; return [X + (mix(a[0], b[0], f) + .5) * L, Y + (mix(a[1], b[1], f) + .5) * L]; };
    con(() => { c.beginPath(); c.rect(X, Y, L * 11, L * 12); c.clip(); const s = com.find(([n]) => av < n); if (s) { const [x, y] = [X + (s[1][0] + .5) * L, Y + (s[1][1] + .5) * L], z = 1 + .08 * Math.sin(t * 12); chata(x - 34 * z, y - 26 * z, 68 * z, 52 * z, 3, true); }
      c.strokeStyle = NE; c.lineWidth = 68; c.lineCap = c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 60; i++) { const [x, y] = en(av - largo + largo * i / 60); i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); const [hx, hy] = en(av), [ax, ay] = en(av - .4), an = Math.atan2(hy - ay, hx - ax); redondo(hx, hy, 44, '#3a3524'); for (const q of [-1, 1]) redondo(hx + Math.cos(an + q * .8) * 24, hy + Math.sin(an + q * .8) * 24, 9, AM); });
    con(() => { c.fillStyle = NE; letra(String(pts), 150); c.textAlign = 'right'; c.fillText(String(pts), 1000, 440); }); etiqueta(t, 18.05, 'Viborita', NE, AM); return; }
  if (t < 23) { // Apilar piedras
    c.fillStyle = ARENA; c.fillRect(-40, -40, W + 80, H + 80); const v = t - 20.5, n = Math.min(8, Math.floor(v / .27)), cam = sal(p(t, 20.6, 2)) * 420; redondo(800, 900 + cam * .3, 200, '#FFDD6B'); con(() => { c.translate(0, cam * .5); poli([[-40, 1700], [230, 1210], [520, 1700]], '#F3DD95'); poli([[420, 1700], [820, 1120], [1240, 1700]], '#F3DD95'); }); c.fillStyle = '#D9BC68'; c.fillRect(-40, 1640 + cam, W + 80, 900);
    const an = i => 640 - i * 30, cx = i => 540 + [0, 14, -10, 12, -14, 8, -6, 10, 0][i], h = 128; for (let i = 0; i <= n; i++) { const g = p(v, i * .27, .25), z = i ? 1 + .12 * Math.exp(-g * 6) * (g < 1) : 1; con(() => { c.translate(cx(i), 1640 + cam - i * h); c.scale(z, 2 - z); chata(-an(i) / 2, -h, an(i), h, i + 1); }); }
    if (n < 8) { const f = v / .27 - n, i = n + 1, d = (i % 2 ? 1 : -1) * 520 * (1 - f); chata(cx(i) + d - an(i) / 2, 1640 + cam - (i + 1) * h - 26 * (1 - ent(f)), an(i), h, i + 1); }
    con(() => { c.fillStyle = NE; letra(String(n), 150); c.textAlign = 'right'; c.fillText(String(n), 1000, 440); }); etiqueta(t, 20.55, 'Apilar piedras', NE, AM); return; }
  if (t < 25.5) { // Trivia
    c.fillStyle = AM; c.fillRect(-40, -40, W + 80, H + 80); const e = reb(p(t, 23.05, .5)), y = mix(2100, 420, e), bien = t >= 24.5; c.fillStyle = '#fff'; caja(60, y, 960, 1330, 60); c.fill(); c.fillStyle = '#E9E5DA'; caja(120, y + 70, 840, 26, 13); c.fill(); c.fillStyle = AM; caja(120, y + 70, 840 * mix(1, .7, p(Math.min(t, 24.5), 23.4, 1.6)), 26, 13); c.fill(); c.fillStyle = NE; letra('', 76); c.fillText('¿Dónde se jugó', 120, y + 220); c.fillText('el Mundial 86?', 120, y + 314);
    ['Argentina', 'Italia', 'México', 'España'].forEach((x, i) => { const k = sal(p(t, 23.45 + i * .08, .3)), Y = y + 400 + i * 180, si = bien && i === 2; con(() => { c.globalAlpha = k; c.translate((1 - k) * 200, 0); c.fillStyle = si ? '#DDEFD9' : '#F6F4EE'; caja(120, Y, 840, 146, 34); c.fill(); if (si) { c.strokeStyle = VERDE; c.lineWidth = 7; c.stroke(); } c.fillStyle = '#625D50'; letra('', 54, 'm'); c.fillText(String(i + 1), 166, Y + 92); c.fillStyle = NE; c.fillText(x, 240, Y + 92); if (si) { const q = p(t, 24.5, .2); c.strokeStyle = VERDE; c.lineWidth = 13; c.lineCap = 'round'; c.beginPath(); c.moveTo(840, Y + 76); c.lineTo(868, Y + 102); if (q > .5) c.lineTo(916, Y + 46); c.stroke(); } }); });
    if (bien) { const k = reb(p(t, 24.5, .35)); con(() => { c.translate(540, y + 1230); c.scale(k, k); centrado('¡Bien! +196', 0, 0, 92, VERDE); }); } etiqueta(t, 23.05, 'Trivia diaria', AM, NE); return; }
  // El podio
  c.fillStyle = ARENA; c.fillRect(-40, -40, W + 80, H + 80); const s = 1; con(() => { c.translate(540, 1100); for (let i = 0; i < 16; i++) { c.rotate(Math.PI / 8); poli([[0, 0], [-130, -1700], [130, -1700]], i % 2 ? ARENA2 : ARENA); } }); con(() => { c.translate(540, 1100); c.rotate(t * .12); for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); poli([[0, 0], [-150, -1800], [150, -1800]], 'rgba(251,231,168,.8)'); } }); c.fillStyle = '#D9BC68'; c.fillRect(-40, 1690, W + 80, 300);
  [['Beto', '11 puntos', 3, 210, 25.75, 2], ['Ana', '14 puntos', 5, 540, 26.25, 1], ['Lu', '8 puntos', 2, 870, 26, 3]].forEach(([q, pt, alto, x, a, pu]) => { for (let i = 0; i < alto; i++) { const k = p(t, a - .3 + i * .07, .3), w = 290 - i * 13; if (k > 0) chata(x - w / 2 + (i % 2 ? 6 : -6), mix(300, 1690 - (i + 1) * 120, ent(k)), w, 120, i + pu * 3, pu === 1 && i === alto - 1); } const k = reb(p(t, a + .3, .35)); if (k > 0) con(() => { c.translate(x, 1690 - alto * 120 - 100); c.scale(k, k); centrado(q, 0, 0, 84, NE); centrado(pt, 0, 56, 44, '#625D50', 'm'); }); });
  if (t > 26.6) for (let i = 0; i < 46; i++) { const v = t - 26.6; con(() => { c.translate(azar(i, 1) * 1080, -60 + v * (620 + azar(i, 2) * 300) - azar(i, 3) * 500); c.rotate(i + t * 4); c.fillStyle = [AM, '#E08A4F', '#C98F00', '#B4452F'][i % 4]; c.fillRect(-14, -8, 28, 16); }); }
  titulo(['El domingo', 'hay campeón.'], t, 26.5, 28.2, NE);
}

/* ---------- 4. Hombre Lobo (28 a 36,5) ---------- */
function hombreLobo(t, I) {
  pueblo(t, 28); const f = sal(p(t, 28.9, .5)); if (t < 31) { const s = ent(p(t, 30.6, .35)); con(() => { c.beginPath(); c.rect(0, 0, W, 1420); c.clip(); lobo(400, mix(1800, 1130, f) + s * 900, 620); }); con(() => { c.fillStyle = LOBO; }); }
  if (t < 31) { con(() => { c.beginPath(); c.rect(0, 1395, W, 600); c.clip(); pueblo(t, 28); }); }
  titulo(['Hombre Lobo'], t, 28.15, 30.6, HUESO, { tam: 134 }); titulo(['Cae la noche', 'en el pueblo.'], t, 29, 30.6, AM, { tam: 84, y: 310 });
  if (t > 30.4) { const e = reb(p(t, 30.5, .7)), s = ent(p(t, 36.2, .35)); con(() => { c.globalAlpha = .55 * p(t, 30.5, .5); c.fillStyle = LOBO; c.fillRect(-40, -40, W + 80, H + 80); });
    const z = 1 + .28 * (io(p(t, 32.1, .4)) - io(p(t, 33.6, .3))); telefono(() => pantallas(t, [[0, I.sala], [33.75, I.votar], [35, I.resultado]]), { y: mix(2050, 480, Math.min(1, e)) + s * 1700, giro: vaiven(t) - (1 - e) * .12, zoom: z, foco: [150, 0], marco: '#2b3158', encima: () => { resalta(t, 32.4, 33.5, 27, 178, 137, 137, AM); toque(t, 34.6, 195, 776); } });
    titulo(['Jugá con amigos', 'de afuera.'], t, 30.6, 32.4, HUESO, { tam: 108 }); titulo(['Sin instalar', 'nada.'], t, 32.45, 33.8, AM); titulo(['¿Quién es', 'el lobo?'], t, 33.85, 35, HUESO); titulo(['Era Beto.', 'Obvio.'], t, 35.05, 36.6, AM); }
}

/* ---------- 5. Dragones (36,5 a 46) ---------- */
function dragones(t, I) {
  c.fillStyle = NOCHE; c.fillRect(-40, -40, W + 80, H + 80); const Y = 1050;
  if (t < 40.4) { const cae = p(t, 36.9, 1.1), s = ent(p(t, 39.6, .35)), ya = t >= 38, x = mix(-330, 540, sal(cae)), y = Y - Math.abs(Math.cos(cae * Math.PI * 2.5)) * 400 * (1 - cae), v = t - 38;
    if (ya && v < .7) { con(() => { c.globalAlpha = .35 * (1 - v / .7); redondo(540, Y, 470, AMBAR); c.globalAlpha = 1 - v / .7; c.strokeStyle = AMBAR; c.lineWidth = 14; c.beginPath(); c.arc(540, Y, 315 * (.8 + 3 * sal(v / .7)), 0, 7); c.stroke(); }); for (let i = 0; i < 18; i++) { const an = i * Math.PI / 9 + .17, d = 250 + (510 + (i * 53 % 7) * 70) * sal(v / .7); con(() => { c.globalAlpha = 1 - (v / .7) ** 2; redondo(540 + Math.cos(an) * d, Y + Math.sin(an) * d, i % 3 ? 8 : 13, i % 4 ? AMBAR : HUESO); }); } }
    con(() => { c.globalAlpha = .45 * (1 - p(t, 39.6, .15)); c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, Y + 346, 230 * (1 - (Y - y) / 700), 24, 0, 0, 7); c.fill(); });
    con(() => { c.translate(0, -s * 1900); const caras = ['7', '13', '4', '18', '9', '2', '16']; d20(x, y, 300 * (ya ? 1 + .14 * Math.exp(-p(t, 38, .5) * 6) : 1), ya ? 0 : (cae - 1) * 9, ya ? '20' : caras[Math.floor(cae * 14) % 7], ya ? HUESO : AMBAR); const k = p(t, 38.25, .25), q = p(t, 38.75, .3); if (k > 0) con(() => { c.globalAlpha = cl(k * 3); c.translate(540, 560); const e = 1.5 - .5 * sal(k); c.scale(e, e); centrado('Dragones', 0, 0, 200, AMBAR, 's'); }); con(() => { c.globalAlpha = q; centrado('D&D ahora tiene su propia app.', 540, 1590 + (1 - sal(q)) * 40, 62, HUESO, 's'); }); }); }
  if (t > 39.75) { const e = reb(p(t, 39.8, .7)), s = ent(p(t, 45.7, .35)); telefono(() => { pantallas(t, [[0, I.mundos], [42, I.ficha], [44, I.oraculo]]); const k = io(p(t, 44, .35)); if (k > 0) con(() => { c.translate((1 - k) * TW, 0); [[44.5, 124, 32], [44.75, 156, 31], [45, 187, 30], [45.2, 218, 46]].forEach(([a, y, h]) => { const q = 1 - p(t, a, .25); if (q > 0) { c.globalAlpha = q; c.fillStyle = NOCHE; c.fillRect(0, y * K, TW, h * K); } }); c.globalAlpha = 1; if (t < 44.5) for (let i = 0; i < 3; i++) { c.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 8 - i * .7)); redondo(50 + i * 34, 285, 10, AMBAR); } }); },
      { y: mix(2050, 480, Math.min(1, e)) + s * 1700, giro: vaiven(t) + (1 - e) * .12, zoom: 1 + .12 * io(p(t, 44.9, .5)), foco: [195, 0], marco: '#2b303c', encima: () => { resalta(t, 40.9, 41.4, 16, 68, 358, 165, AMBAR); resalta(t, 41.35, 41.85, 16, 243, 358, 225, AMBAR); resalta(t, 42.8, 43.8, 16, 382, 358, 194, AMBAR); } });
    const o = { peso: 's', tam: 112 }; titulo(['Todos', 'tus mundos.'], t, 40.15, 42, HUESO, o); titulo(['Tu ficha,', 'siempre a mano.'], t, 42.05, 44, HUESO, o); titulo(['El Oráculo', 'contesta.'], t, 44.05, 46, HUESO, o); }
}

/* ---------- 6. Cierre: las dos apps (46 a 50) ---------- */
function cierre(t, I) {
  const a = sal(p(t, 46, .35)), b = sal(p(t, 46.25, .35)); con(() => { c.translate(-(1 - a) * W, 0); poli([[-40, -40], [W + 40, -40], [W + 40, 900], [-40, 1020]], AM); }); con(() => { c.translate((1 - b) * W, 0); poli([[-40, 1020], [W + 40, 900], [W + 40, H + 40], [-40, H + 40]], NOCHE); });
  const icono = (im, y, t0) => { const k = reb(p(t, t0, .45)); if (k <= 0) return; con(() => { c.translate(540, y); c.scale(k, k); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 50; c.shadowOffsetY = 20; c.fillStyle = '#fff'; caja(-170, -170, 340, 340, 80); c.fill(); c.shadowColor = 'transparent'; caja(-170, -170, 340, 340, 80); c.clip(); c.drawImage(im, -170, -170, 340, 340); }); };
  // chiste final: a la piedra le salen orejas de lobo
  const o = reb(p(t, 48.5, .3)); if (o > 0) con(() => { c.translate(540, 330 - 160); for (const q of [-1, 1]) con(() => { c.translate(q * 105, 14); c.scale(q, o); poli([[-52, 0], [40, -128], [62, 8]], '#B4452F'); poli([[-14, -10], [34, -88], [44, -6]], '#D8644A'); }); });
  icono(I.iPiedra, 330, 46.5); icono(I.iDragones, 1290, 47); const pal = (tx, y, t0, col, q, tam) => { const k = p(t, t0, .3); con(() => { c.globalAlpha = k; centrado(tx, 540, y + (1 - sal(k)) * 50, tam, col, q); }); };
  pal('La Piedra Autista', 640, 46.65, NE, 'g', 104); pal('El grupo, las fotos y el Arcade.', 735, 46.8, NE, 'm', 54); pal('Dragones', 1625, 47.15, AMBAR, 's', 130); pal('Pedile tu código al DM.', 1725, 47.3, HUESO, 'm', 54);
  if (t > 48.5) { const k = reb(p(t, 48.6, .3)); con(() => { c.translate(850, 190); c.rotate(.1); c.scale(k, k); c.fillStyle = '#fff'; caja(-150, -62, 300, 112, 40); c.fill(); poli([[-120, 30], [-60, 40], [-140, 92]], '#fff'); centrado('¡Auuu!', 0, 16, 62, '#B4452F'); }); }
}

function dibujar(t, I) {
  const tiembla = [[.5, 8], [1, 9], [1.5, 10], [2, 11], [2.5, 20], [3.5, 14], [14.1, 22], [26.25, 10], [38, 26], [48.5, 8]].reduce((s, [a, f]) => t >= a && t < a + .4 ? f * (1 - (t - a) / .4) ** 2 : s, 0); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = AM; c.fillRect(0, 0, W, H);
  con(() => { c.translate(Math.sin(t * 97) * tiembla, Math.cos(t * 83) * tiembla);
    if (t < 5) apertura(t); else if (t < 14) juntada(t, I); else if (t < 28) arcade(t, I); else if (t < 36.5) hombreLobo(t, I); else if (t < 46) dragones(t, I); else { c.fillStyle = NOCHE; c.fillRect(-40, -40, W + 80, H + 80); cierre(t, I); }
    // cambios de escena
    for (const [a, col, x, y] of [[13.65, NE, 540, 1200], [27.65, CIELO, 790, 1500], [36.15, NOCHE, 0, 1050]]) if (t < Math.ceil(a * 2) / 2 && t >= a) tapa(t, a, col, x, y); });
}

/* ---------- Música y sonidos, hechos con código ---------- */
async function audio() {
  const R = 48000, x = new OfflineAudioContext(2, R * DUR, R), m = x.createGain(), comp = x.createDynamicsCompressor(); m.connect(comp); comp.connect(x.destination); m.gain.setValueAtTime(.8, 0); m.gain.setValueAtTime(.8, 49.2); m.gain.linearRampToValueAtTime(0, DUR);
  const rui = x.createBuffer(1, R, R); { const d = rui.getChannelData(0); let s = 7; for (let i = 0; i < R; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; } }
  const nota = (f, t, d, v, tipo = 'sine', f2, pan = 0) => { const o = x.createOscillator(), g = x.createGain(), q = x.createStereoPanner(); q.pan.value = pan; o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(q).connect(m); o.start(t); o.stop(t + d + .02); };
  const ruido = (t, d, v, tipo, f, f2) => { const s = x.createBufferSource(), g = x.createGain(), q = x.createBiquadFilter(); s.buffer = rui; q.type = tipo; q.frequency.setValueAtTime(f, t); if (f2) q.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q).connect(g).connect(m); s.start(t, 0, d); };
  const hz = n => 440 * 2 ** ((n - 69) / 12), bombo = (t, v = .8) => nota(150, t, .28, v, 'sine', 42), palma = (t, v = 1) => { ruido(t, .16, .3 * v, 'bandpass', 1700); ruido(t + .012, .12, .2 * v, 'bandpass', 2300); }, plato = (t, v = .07) => ruido(t, .05, v, 'highpass', 8000), marimba = (n, t, v = .2, pan = 0) => { nota(hz(n), t, .42, v, 'sine', 0, pan); nota(hz(n) * 4, t, .1, v * .3, 'sine', 0, pan); }, bip = (n, t, v = .06, d = .12, pan = 0) => nota(hz(n), t, d, v, 'square', 0, pan);
  const barrido = t => { const s = x.createBufferSource(), g = x.createGain(), q = x.createBiquadFilter(); s.buffer = rui; q.type = 'bandpass'; q.frequency.setValueAtTime(400, t); q.frequency.exponentialRampToValueAtTime(3500, t + .35); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.16, t + .2); g.gain.linearRampToValueAtTime(0, t + .4); s.connect(q).connect(g).connect(m); s.start(t, 0, .45); };
  const golpe = (t, v = 1) => { nota(95, t, .9, v, 'sine', 28); ruido(t, .35, .5 * v, 'lowpass', 900, 120); }, piedrazo = (t, i, v = .6) => { nota(180 + i * 26, t, .16, v, 'triangle', 90 + i * 12); ruido(t, .08, .4 * v, 'bandpass', 1300 + i * 150); };
  // apertura: cada piedra suena un poco más aguda
  PISAN.forEach((t, i) => { piedrazo(t, i, .9); bombo(t, .5); marimba(60 + [0, 4, 7, 12, 16][i], t, .3); }); golpe(2.5, .6); golpe(3, .7); golpe(3.5, .9); palma(4); palma(4.5); palma(4.75); [60, 64, 67, 72].forEach(n => nota(hz(n), 3.5, 1.3, .08, 'triangle'));
  for (const t of [4.85, 8.2, 8.95, 11.2, 12.45, 13.7, 15.45, 17.9, 20.4, 22.95, 25.4, 27.75, 30.4, 33.7, 36.3, 40, 41.95, 43.95, 45.9]) barrido(t);
  const CLARO = [[48, [60, 64, 67, 72]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [43, [59, 62, 67, 71]]], OSCURO = [[45, [57, 60, 64, 69]], [41, [53, 57, 60, 65]], [43, [55, 59, 62, 67]], [40, [56, 59, 64, 68]]], DIB = [0, 2, 1, 3, 2, 1, 3, 2];
  const tramo = (a, b, ac, modo) => { for (let t = a, i = 0; t < b - .01; t += .25, i++) { const [bajo, l] = ac[Math.floor(i / 8) % 4], s = i % 8; const o = modo === 'oscuro', ar = modo === 'arcade'; if (i % 2 === 0 && (!o || s % 4 === 0)) bombo(t, o ? .7 : .6); if (s % 4 === 2) palma(t); plato(t, i % 2 ? .09 : .045); if (ar) { nota(hz(bajo - (s % 2 ? 0 : 12)), t, .2, .13, 'square'); bip(l[DIB[s]] + 12, t, .055, .14, s % 2 ? .35 : -.35); bip(l[DIB[(s + 3) % 8]] + 24, t + .125, .03, .08); } else { if (s % 2 === 0 || s === 5) nota(hz(bajo - 12), t, .3, .34, 'triangle'); marimba(l[DIB[s]] + (o ? 0 : 12), t, o ? .13 : .17, s % 2 ? .3 : -.3); if (s === 0) l.slice(0, 3).forEach(n => nota(hz(n), t, 1.9, o ? .07 : .04, o ? 'sawtooth' : 'triangle')); } } };
  tramo(5, 13.75, CLARO); golpe(14.1, .9); tramo(14.5, 27.75, CLARO, 'arcade');
  // juntada
  nota(1318, 6.5, .5, .22); nota(1976, 6.62, .7, .2); for (const t of [7.95, 8.75, 11.05, 12.3]) nota(900, t, .07, .22); ruido(9.02, .05, .5, 'highpass', 3000); ruido(9.12, .07, .35, 'highpass', 2000); for (let i = 0; i < 6; i++) nota(500 + i * 90, 10.2 + i * .1, .12, .2, 'sine', 1000 + i * 120);
  // arcade
  [72, 76, 79, 84].forEach((n, i) => bip(n, 14.1 + i * .08, .1, .2)); bip(88, 16.75, .14, .22); nota(700, 17, .1, .3, 'sine', 1400); for (const n of [14, 22, 27]) { const t = 18 + (n - 6) / 10.3; bip(84, t, .12, .08); bip(91, t + .07, .12, .14); } for (let i = 1; i <= 8; i++) piedrazo(20.5 + i * .27, i, .5); bip(79, 24.5, .12, .1); bip(84, 24.6, .12, .1); bip(91, 24.7, .12, .3);
  for (const [t, i] of [[25.75, 2], [26, 3], [26.25, 5]]) piedrazo(t + .1, i, .7); [72, 76, 79, 84, 88].forEach((n, i) => { bip(n, 26.6 + i * .07, .1, .5); marimba(n, 26.6 + i * .07, .2); });
  // el pueblo: todo más callado, y un aullido
  { const t = 28.9, o = x.createOscillator(), o2 = x.createOscillator(), g = x.createGain(), g2 = x.createGain(); g2.gain.value = .25; for (const [q, k] of [[o, 1], [o2, 2]]) { q.type = 'sine'; q.frequency.setValueAtTime(290 * k, t); q.frequency.exponentialRampToValueAtTime(590 * k, t + .45); q.frequency.setValueAtTime(590 * k, t + .9); q.frequency.exponentialRampToValueAtTime(380 * k, t + 1.7); q.start(t); q.stop(t + 1.8); } g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.2, t + .4); g.gain.setValueAtTime(.2, t + 1); g.gain.exponentialRampToValueAtTime(.001, t + 1.75); o.connect(g); o2.connect(g2).connect(g); g.connect(m); }
  [45, 52, 57].forEach(n => nota(hz(n), 28, 2.6, .1, 'sawtooth')); for (let t = 28, i = 0; t < 30.5; t += .5, i++) nota(hz([69, 72, 71, 68, 69][i % 5]), t, .5, .12, 'triangle', 0, i % 2 ? .4 : -.4); bombo(28, .7); bombo(29, .5); bombo(30, .5); tramo(30.5, 36.25, OSCURO, 'oscuro'); nota(900, 34.6, .07, .22); golpe(35.1, .7);
  // el dado
  for (const k of [.2, .6, .999]) { ruido(36.9 + 1.1 * k, .09, .5, 'bandpass', 1200); nota(230, 36.9 + 1.1 * k, .1, .4, 'triangle', 120); } golpe(38, 1); [69, 72, 76, 81].forEach((n, i) => nota(hz(n), 38.05 + i * .07, 1.4, .15)); golpe(38.25, .5); tramo(38.5, 46, OSCURO, 'oscuro'); [44.5, 44.75, 45, 45.25].forEach((t, i) => nota(hz(76 + [0, 3, 5, 8][i]), t, .4, .12));
  // cierre
  golpe(46.5, .6); golpe(47, .7); tramo(46.5, 48.5, CLARO); [60, 64, 67, 72, 76].forEach(n => nota(hz(n), 48.5, 1.4, .1, 'triangle')); golpe(48.5, .7); nota(420, 48.6, .9, .22, 'sine', 820);
  return x.startRendering();
}

const cargarImg = async o => Object.fromEntries(await Promise.all(Object.entries(o).map(async ([k, u]) => { const i = new Image(); i.src = u; await i.decode(); return [k, await createImageBitmap(i, { resizeWidth: k[0] === 'i' ? 340 : /^f\d/.test(k) ? 832 : i.width })]; })));
window.preparar = async o => { c.imageSmoothingQuality = 'high'; window.I = await cargarImg(o); await document.fonts.ready; };
window.cuadro = t => { dibujar(t, window.I); return cv.toDataURL('image/jpeg', .8); };
window.producir = async fps => {
  const { Muxer, ArrayBufferTarget } = Mp4Muxer, son = await audio(), pico = Math.max(...[0, 1].map(n => son.getChannelData(n).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 }, fastStart: 'in-memory' }); let err;
  const ve = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => { err = e; } }), ae = new AudioEncoder({ output: (k, m) => mux.addAudioChunk(k, m), error: e => { err = e; } });
  ve.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 2_300_000, framerate: fps }); ae.configure({ codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate: 48000, bitrate: 128000 });
  const N = son.length, nor = .89 / pico; for (let i = 0; i < N; i += 4800) { const n = Math.min(4800, N - i), d = new Float32Array(n * 2); for (const q of [0, 1]) { const s = son.getChannelData(q); for (let j = 0; j < n; j++) d[q * n + j] = s[i + j] * nor; } const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: i / 48000 * 1e6, data: d }); ae.encode(a); a.close(); }
  for (let i = 0; i < DUR * fps; i++) { if (err) throw err; dibujar(i / fps, window.I); const f = new VideoFrame(cv, { timestamp: i / fps * 1e6, duration: 1e6 / fps }); ve.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); while (ve.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2)); }
  await ve.flush(); await ae.flush(); if (err) throw err; mux.finalize(); const b = new Uint8Array(mux.target.buffer); for (let i = 0; i < b.length; i += 3e6) { let s = ''; const z = b.subarray(i, i + 3e6); for (let j = 0; j < z.length; j += 30000) s += String.fromCharCode(...z.subarray(j, j + 30000)); await guardar(btoa(s)); } return { bytes: b.length, pico };
};
