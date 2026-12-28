// Trailer de La Piedra Autista: todo se dibuja en función del tiempo t (segundos). 120 pulsos por minuto: un pulso = 0,5 s.
const W = 1080, H = 1920, DUR = 39, cv = document.createElement('canvas'); cv.width = W; cv.height = H; document.body.append(cv);
const c = cv.getContext('2d', { alpha: false }); const AM = '#FFC91F', NE = '#1E1B12', NOCHE = '#12151C', AMBAR = '#E3A857', HUESO = '#ECE7DC';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), p = (t, a, d) => cl((t - a) / d), mix = (a, b, k) => a + (b - a) * k;
const sal = k => 1 - (1 - k) ** 3, ent = k => k ** 3, io = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, reb = k => k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const con = f => { c.save(); f(); c.restore(); };
const caja = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const letra = (s, tam, peso = 'g') => { c.font = peso === 'g' ? `${tam}px "Segoe UI Black"` : peso === 's' ? `700 ${tam}px Georgia` : peso === 'm' ? `600 ${tam}px "Segoe UI"` : `400 ${tam}px "Segoe UI"`; return c.measureText(s).width; };
const poli = l => { c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); };

/** La piedra del ícono. x, y = punto de apoyo. e = estirada (1 = normal). */
function piedra(x, y, tam, giro = 0, ex = 1, ey = 1, claro = false) {
  con(() => { c.translate(x, y); c.rotate(giro); c.scale(tam / 50 * ex, tam / 50 * ey); c.translate(-54, -76);
    for (const [col, l] of [[claro ? '#3a3524' : NE, [[34,70],[29,56],[38,40],[54,33],[70,38],[79,54],[76,70],[62,76],[42,76]]], ['#4A4433', [[38,40],[54,33],[58,48],[44,54]]], ['#35301F', [[58,48],[70,38],[79,54],[66,62]]]]) { c.fillStyle = col; poli(l); c.fill(); } });
}
const sombra = (x, y, w, a) => { c.fillStyle = `rgba(30,27,18,${a})`; c.beginPath(); c.ellipse(x, y, w, w * .11, 0, 0, 7); c.fill(); };

/** Título de una escena: las palabras entran una por una, a tiempo. */
function titulo(lineas, t, t0, t1, col, { tam = 118, y = 150, peso = 'g', paso = .125 } = {}) {
  let n = 0; const s = ent(p(t, t1 - .3, .3)); if (t < t0 || t >= t1) return;
  lineas.forEach((l, i) => { letra(l, tam, peso); let x = 80; for (const pal of l.split(' ')) { const k = p(t, t0 + n++ * paso, .4); const an = c.measureText(pal + ' ').width;
    con(() => { c.globalAlpha = cl(k * 4) * (1 - s); c.translate(x - s * 260, y + (i + 1) * tam * 1.04 + (1 - sal(k)) * 90); c.fillStyle = col; c.fillText(pal, 0, 0); }); x += an; } });
}

/** El celular con una captura adentro. foco = [x, y] de la captura que queda en el centro al acercarse. */
const TW = 800, TH = TW * 2400 / 1080, K = TW / 1080;
function telefono(img, { x = 540, y = 480, giro = 0, zoom = 1, encima, marco = '#0c0b08' } = {}) {
  con(() => { c.translate(x, y); c.rotate(giro); c.scale(zoom, zoom); c.translate(-TW / 2, 0);
    con(() => { c.shadowColor = 'rgba(0,0,0,.38)'; c.shadowBlur = 70; c.shadowOffsetY = 34; c.fillStyle = marco; caja(-20, -20, TW + 40, TH + 40, 84); c.fill(); });
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 3; caja(-18, -18, TW + 36, TH + 36, 82); c.stroke();
    caja(0, 0, TW, TH, 64); c.clip(); c.fillStyle = '#fff'; c.fillRect(0, 0, TW, TH);
    (typeof img === 'function' ? img : () => c.drawImage(img, 0, 0, TW, TH))(); encima?.(); });
}
const toque = (t, t0, x, y) => { const k = p(t, t0, .55); if (k <= 0 || k >= 1) return; c.fillStyle = `rgba(30,27,18,${.3 * (1 - k)})`; c.beginPath(); c.arc(x * K, y * K, 26 + 110 * sal(k), 0, 7); c.fill(); };
const resalta = (t, t0, t1, x, y, w, h, col) => { const k = p(t, t0, .35), s = p(t, t1, .25); if (k <= 0 || s >= 1) return; const g = (1 - reb(k)) * 40; c.globalAlpha = (1 - s) * cl(k * 3); c.strokeStyle = col; c.lineWidth = 9; caja((x * K) - g, y * K - g, w * K + 2 * g, h * K + 2 * g, 26); c.stroke(); c.globalAlpha = 1; };

/* ---------- 1. El chat del grupo ---------- */
const CHAT = [[.25, '¿Qué hacemos el sábado?', 0], [.75, '¿A qué hora era?', 1], [1.25, '¿En lo de quién?', 0], [1.62, '¿Quién lleva el hielo?', 1], [1.95, 'Falta uno para el 5', 0], [2.22, '¿Quién tiene el truco?', 0], [2.46, '¿Cuánto era la cancha?', 1], [2.66, '¿Quién reservó?', 0], [2.84, '¿A qué hora era??', 1], [2.99, '¿Y el hielo?', 0], [3.12, 'Hola?', 1], [3.24, '¿Entonces?', 0]];
const COL = ['#fff', '#dff3d3'], ALTO = 142; const PISO = 1500, GOLPE = 4;
function chat(t) {
  c.fillStyle = '#e9e3d8'; c.fillRect(-40, -40, W + 80, H + 80); const sube = CHAT.reduce((s, [a], i) => s + sal(p(t, a, .22)) * ALTO, 0); const v = t - GOLPE;
  CHAT.forEach(([a, tx, der], i) => { const k = p(t, a, .28); if (k <= 0) return; letra(tx, 54, 'm'); const w = c.measureText(tx).width + 84, antes = CHAT.slice(0, i).length * ALTO;
    let x = der ? W - 60 - w : 60, y = PISO - 40 - sube + antes, g = 0; if (v > 0) { const s = Math.sin(i * 12.9) * 1.0; x += (s * 1500 + (der ? 500 : -500)) * v; y += -1500 * (1 + Math.cos(i * 7) * .4) * v + 3600 * v * v; g = s * 6 * v; }
    con(() => { c.translate(x + w / 2, y + 56); c.rotate(g); const e = reb(k); c.scale(e, e); c.shadowColor = 'rgba(0,0,0,.14)'; c.shadowBlur = 12; c.shadowOffsetY = 4; c.fillStyle = COL[der]; caja(-w / 2, -56, w, 112, 34); c.fill(); c.shadowColor = 'transparent'; letra(tx, 54, 'm'); c.fillStyle = '#2b2a26'; c.fillText(tx, -w / 2 + 42, 19); }); });
}

/* ---------- Escenas ---------- */
function dibujar(t, I) {
  const tiembla = [[4, 26], [37.5, 14], [25.5, 12]].reduce((s, [a, f]) => t >= a && t < a + .5 ? f * (1 - (t - a) / .5) ** 2 : s, 0); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = AM; c.fillRect(0, 0, W, H);
  con(() => { c.translate(Math.sin(t * 97) * tiembla, Math.cos(t * 83) * tiembla);
    if (t < 4.7) chat(t);
    if (t >= 4 && t < 8.4) { const r = sal(p(t, 4, .6)) * 2300; c.fillStyle = AM; c.beginPath(); c.arc(540, 1250, r, 0, 7); c.fill(); }
    if (t >= 3.45 && t < 8.4) portada(t);
    if (t >= 7.7 && t < 24.4) piedraEscenas(t, I);
    if (t >= 23.8 && t < 34.6) dragones(t, I);
    if (t >= 34) final(t);
  });
}
function portada(t) {
  const f = t < 4 ? mix(-300, 1400, ent(p(t, 3.45, .55)) ) : 1400, g = p(t, 4, .5), a = t >= 4 ? 1 - .32 * Math.exp(-g * 5) * Math.cos(g * 14) : 1.12, sube = io(p(t, 4.45, .5)), s = ent(p(t, 7.65, .45));
  if (t >= 4) sombra(540, 1400 - sube * 190 + 6, 330, .22 * (1 - s));
  piedra(540, f - sube * 190 - s * 1900, 560, s * -.5, 2 - a, a);
  if (t >= 4 && t < 5) for (let i = 0; i < 14; i++) { const v = t - 4, an = -Math.PI * (i + .5) / 14, d = 900 + (i * 53 % 7) * 130; con(() => { c.globalAlpha = 1 - v; c.fillStyle = i % 3 ? NE : '#7A5700'; c.translate(540 + Math.cos(an) * d * v, 1390 + Math.sin(an) * d * v + 1500 * v * v); c.rotate(v * 9 + i); c.fillRect(-13, -13, 26, 26); }); }
  const pal = (tx, t0, y, tam) => { const k = p(t, t0, .22); if (k <= 0) return; con(() => { c.translate(540, y - s * 1900); const e = mix(1.9, 1, sal(k)); c.scale(e, e); c.globalAlpha = cl(k * 3); c.fillStyle = NE; c.textAlign = 'center'; letra(tx, tam); c.fillText(tx, 0, 0); }); };
  pal('LA PIEDRA', 5, 520, 176); pal('AUTISTA', 5.5, 690, 176);
  const k = p(t, 6.25, .4); if (k > 0) con(() => { c.globalAlpha = k; c.fillStyle = NE; c.textAlign = 'center'; letra('La app del grupo', 66, 'm'); c.fillText('La app del grupo', 540, 1400 + (1 - sal(k)) * 40 - s * 1900); });
}
function piedraEscenas(t, I) {
  const entra = reb(p(t, 7.85, .75)), sale = ent(p(t, 23.9, .45)); const y = mix(2050, 480, entra) + sale * 1700;
  // la pantalla de adentro cambia corriéndose de costado, a tiempo
  const pasos = [[0, I.inicio], [10, I.noche], [12, I.inicio], [16, I.juegos], [20, I.futbol]]; let n = 0; pasos.forEach(([a], i) => { if (t >= a) n = i; });
  const pant = () => { const k = n ? io(p(t, pasos[n][0], .4)) : 1, d = n === 2 ? -1 : 1; if (k < 1) c.drawImage(pasos[n - 1][1], -d * k * TW * .35, 0, TW, TH); c.drawImage(pasos[n][1], d * (1 - k) * TW, 0, TW, TH); };
  const z = 1 + .1 * (io(p(t, 13, .5)) - io(p(t, 15.6, .4))) + .3 * (io(p(t, 21, .5)) - io(p(t, 23.6, .4)));
  telefono(pant, { y, giro: Math.sin(t * .8) * .012 + (1 - entra) * .12 - (t > 16 && t < 20 ? .02 : 0), zoom: z, encima: () => {
    toque(t, 9.6, 540, 890); resalta(t, 10.75, 11.75, 28, 735, 1024, 480, NE);
    if (t > 12.8 && t < 16.1) { aviso(t, 13, 'Beto', 'Yo llevo el hielo'); aviso(t, 14.25, 'Ana', 'Llego 10 minutos tarde'); }
    resalta(t, 21.35, 22.35, 48, 892, 640, 84, NE); resalta(t, 22.5, 23.6, 48, 1050, 640, 84, '#2B6E33'); } });
  // las tapas de los juegos saltan de la pantalla
  if (t > 17 && t < 20.2) [[I.ajedrez, 240, 800, -.16], [I.domino, 850, 930, .13], [I.generala, 250, 1360, .1], [I.truco, 830, 1500, -.12]].forEach(([im, x, yy, g], i) => { const k = p(t, 17 + i * .25, .45), s = ent(p(t, 19.6, .35)); if (k <= 0) return; con(() => { c.translate(mix(300, x, sal(k)), mix(800 + i * 230, yy, sal(k)) + s * 1500); c.rotate(g + Math.sin(t * 2 + i) * .02); const e = reb(k) * .43; c.scale(e, e); c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 40; c.shadowOffsetY = 18; c.fillStyle = '#fff'; caja(-480, -480, 960, 960, 80); c.fill(); c.shadowColor = 'transparent'; caja(-440, -440, 880, 880, 50); c.clip(); c.drawImage(im, -440, -440, 880, 880); }); });
  titulo(['Armá', 'la juntada.'], t, 8.25, 12, NE); titulo(['Avisá lo', 'que quieras.'], t, 12.1, 16, NE); titulo(['Elegí a qué', 'se juega.'], t, 16.1, 20, NE);
  titulo(['¿Cuántos', 'faltan?'], t, 20.1, 22.2, NE); titulo(['¿Cuánto', 'se paga?'], t, 22.25, 24.2, NE);
}
function aviso(t, t0, quien, tx) {
  const k = p(t, t0, .4), s = ent(p(t, t0 + (quien === 'Ana' ? 1.6 : 1.1), .25)); if (k <= 0 || s >= 1) return;
  con(() => { c.translate(0, mix(-240, 26, reb(k)) - s * 260); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 36; c.shadowOffsetY = 12; c.fillStyle = '#fff'; caja(22, 0, TW - 44, 176, 44); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = AM; c.beginPath(); c.arc(100, 88, 46, 0, 7); c.fill(); piedra(100, 116, 58);
    c.fillStyle = NE; letra(quien, 40, 'm'); c.fillText(quien, 170, 76); c.fillStyle = '#625D50'; letra(tx, 38, 'n'); c.fillText(tx, 170, 128); c.font = '400 28px "Segoe UI"'; c.fillText('La Piedra · ahora', TW - 290, 70); });
}
function d20(x, y, r, g, n, col, fondo) {
  con(() => { c.translate(x, y); c.rotate(g); const v = [...Array(6)].map((_, i) => [Math.sin(i * Math.PI / 3) * r, -Math.cos(i * Math.PI / 3) * r]), tr = [[0, -r * .56], [r * .5, r * .3], [-r * .5, r * .3]]; c.fillStyle = fondo; c.strokeStyle = col; c.lineWidth = r * .05; c.lineJoin = 'round'; poli(v); c.fill(); c.stroke(); poli(tr); c.stroke();
    c.beginPath(); for (const [a, b] of [[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]]) { c.moveTo(...v[a]); c.lineTo(...tr[b]); } c.stroke(); c.fillStyle = col; c.textAlign = 'center'; letra(n, r * .4, 's'); c.fillText(n, 0, r * .16); });
}
function dragones(t, I) {
  const osc = sal(p(t, 25.5, .6)); if (osc > 0) { c.fillStyle = NOCHE; c.beginPath(); c.arc(540, 1050, osc * 2300, 0, 7); c.fill(); }
  const cae = p(t, 24.4, 1.1), s = ent(p(t, 27.6, .35));
  if (t > 24.4 && t < 28) { const y = 1050 - Math.abs(Math.cos(cae * Math.PI * 2.5)) * 400 * (1 - cae) , x = mix(-250, 540, sal(cae)); const caras = ['7', '13', '4', '18', '9', '2', '16']; d20(x, y - s * 1700, 300 * (1 + .12 * Math.exp(-p(t, 25.5, .5) * 6) * (t > 25.5)), cae >= 1 ? 0 : (cae - 1) * 9, cae >= 1 ? '20' : caras[Math.floor(cae * 14) % 7], osc > .1 ? AMBAR : NE, osc > .1 ? '#1C212B' : '#FFD95C'); }
  if (t > 25.5 && t < 26.5) for (let i = 0; i < 18; i++) { const v = t - 25.5, a = i / 18 * 6.283; con(() => { c.globalAlpha = 1 - v; c.fillStyle = AMBAR; c.beginPath(); c.arc(540 + Math.cos(a) * (320 + 900 * sal(v)), 1050 + Math.sin(a) * (320 + 900 * sal(v)), 9 * (1 - v) + 2, 0, 7); c.fill(); }); }
  titulo(['¿Y si hay', 'dragones?'], t, 24.4, 25.5, NE, { peso: 's' }); titulo(['También hay', 'dragones.'], t, 25.75, 28, HUESO, { peso: 's' });
  if (t > 27.6) { const e = reb(p(t, 27.7, .7)), sa = ent(p(t, 33.7, .5)); const baja = io(p(t, 29, 1.6));
    telefono(() => { const k = io(p(t, 31, .4)); if (k < 1) c.drawImage(I.ficha, -k * TW * .35, 0, TW, TH); if (k > 0) { con(() => { c.translate((1 - k) * TW, 0); c.drawImage(I.oraculo, 0, 0, TW, TH);
        // la respuesta aparece renglón por renglón
        const ren = [[31.75, 440, 90], [32, 525, 80], [32.25, 600, 90], [32.5, 685, 110]]; ren.forEach(([a, yy, h]) => { const q = 1 - p(t, a, .3); if (q > 0) { c.globalAlpha = q; c.fillStyle = NOCHE; c.fillRect(0, yy * K, TW, h * K); c.globalAlpha = 1; } });
        if (t < 31.8) for (let i = 0; i < 3; i++) { c.fillStyle = AMBAR; c.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 7 - i * .7)); c.beginPath(); c.arc(50 + i * 34, 360, 10, 0, 7); c.fill(); } c.globalAlpha = 1; }); } },
      { y: mix(2050, 480, e) + sa * 1700, giro: Math.sin(t * .8) * .012 + (1 - e) * -.12, zoom: 1 + .06 * baja + .08 * io(p(t, 32.6, .5)), marco: '#2b303c', encima: () => resalta(t, 28.75, 30.2, 28, 480, 1024, 220, AMBAR) });
    titulo(['Tu ficha,', 'en el bolsillo.'], t, 28.1, 31, HUESO, { peso: 's', tam: 112 }); titulo(['El Oráculo', 'contesta.'], t, 31.1, 34, HUESO, { peso: 's', tam: 112 }); }
}
function final(t) {
  const r = sal(p(t, 34, .55)) * 2300; c.fillStyle = AM; c.beginPath(); c.arc(540, 1200, r, 0, 7); c.fill(); if (t < 34.25) return;
  const f = mix(-400, 1330, ent(p(t, 34.25, .25))), g = p(t, 34.5, .5), base = t >= 34.5 ? 1 - .2 * Math.exp(-g * 5) * Math.cos(g * 14) : 1.08;
  // chiste final: alguien vuelve a preguntar por el hielo y la piedra le salta encima
  const sal2 = p(t, 37, .5), salto = Math.sin(sal2 * Math.PI) * 210, g2 = p(t, 37.5, .5), a = sal2 >= 1 ? 1 - .25 * Math.exp(-g2 * 5) * Math.cos(g2 * 14) : base; const k = p(t, 36.35, .3);
  sombra(540, 1336, 300 * (1 - salto / 900), t >= 34.5 ? .22 : 0);
  if (k > 0 && t < 37.5) { const y = 1290; con(() => { c.translate(540, y); const corre = sal(p(t, 36.35, .3)); c.scale(reb(k), reb(k) * (sal2 > .93 ? .5 : 1)); c.shadowColor = 'rgba(0,0,0,.25)'; c.shadowBlur = 16; c.fillStyle = '#fff'; caja(-210, -58, 420, 112, 34); c.fill(); c.shadowColor = 'transparent'; c.fillStyle = '#2b2a26'; c.textAlign = 'center'; letra('¿Y el hielo?', 54, 'm'); c.fillText('¿Y el hielo?', 0, 17); }); }
  const arriba = k > 0 && t < 37.5 ? sal(p(t, 36.35, .22)) * 116 * (1 - ent(sal2)) : 0;
  piedra(540, f - salto - arriba, 500, Math.sin(sal2 * Math.PI * 2) * .1, 2 - a, a);
  const pal = (tx, t0, y, tam, q = 'g') => { const e = p(t, t0, .3); if (e <= 0) return; con(() => { c.globalAlpha = cl(e * 3); c.translate(540, y); const z = q === 'g' ? mix(1.5, 1, sal(e)) : 1; c.scale(z, z); c.fillStyle = NE; c.textAlign = 'center'; letra(tx, tam, q); c.fillText(tx, 0, q === 'g' ? 0 : (1 - sal(e)) * 40); }); };
  pal('LA PIEDRA', 34.5, 410, 176); pal('AUTISTA', 34.75, 580, 176); pal('Instalala y entrá con tu nombre.', 35.5, 1500, 62, 'm');
}

/* ---------- Música y sonidos, hechos con código ---------- */
async function audio() {
  const R = 48000, x = new OfflineAudioContext(2, R * DUR, R), m = x.createGain(), comp = x.createDynamicsCompressor(); m.gain.value = .8; m.connect(comp); comp.connect(x.destination); m.gain.setValueAtTime(.8, 37.9); m.gain.linearRampToValueAtTime(0, DUR);
  const rui = x.createBuffer(1, R, R); { const d = rui.getChannelData(0); let s = 7; for (let i = 0; i < R; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; } }
  const nota = (f, t, d, v, tipo = 'sine', f2, pan = 0) => { const o = x.createOscillator(), g = x.createGain(), q = x.createStereoPanner(); q.pan.value = pan; o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(q).connect(m); o.start(t); o.stop(t + d + .02); };
  const ruido = (t, d, v, tipo, f, f2) => { const s = x.createBufferSource(), g = x.createGain(), q = x.createBiquadFilter(); s.buffer = rui; q.type = tipo; q.frequency.setValueAtTime(f, t); if (f2) q.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(q).connect(g).connect(m); s.start(t, 0, d); };
  const hz = n => 440 * 2 ** ((n - 69) / 12), bombo = (t, v = .8) => nota(150, t, .28, v, 'sine', 42), palma = t => { ruido(t, .16, .3, 'bandpass', 1700); ruido(t + .012, .12, .2, 'bandpass', 2300); }, plato = (t, v = .07) => ruido(t, .05, v, 'highpass', 8000), marimba = (n, t, v = .2, pan = 0) => { nota(hz(n), t, .42, v, 'sine', 0, pan); nota(hz(n) * 4, t, .1, v * .3, 'sine', 0, pan); }, barrido = t => { const s = x.createBufferSource(), g = x.createGain(), q = x.createBiquadFilter(); s.buffer = rui; q.type = 'bandpass'; q.frequency.setValueAtTime(400, t); q.frequency.exponentialRampToValueAtTime(3500, t + .35); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.16, t + .2); g.gain.linearRampToValueAtTime(0, t + .4); s.connect(q).connect(g).connect(m); s.start(t, 0, .45); };
  const golpe = (t, v = 1) => { nota(95, t, .9, v, 'sine', 28); ruido(t, .35, .5 * v, 'lowpass', 900, 120); };
  CHAT.forEach(([t], i) => { nota(520 + i * 45, t, .11, .3, 'sine', 900 + i * 60, i % 2 ? .4 : -.4); }); nota(1400, 3.45, .55, .14, 'sine', 180); golpe(4); golpe(34.5, .8); golpe(37.5, 1);
  for (const t of [5, 5.5]) { bombo(t); palma(t); }  for (const t of [7.65, 9.95, 12, 16, 20, 27.6, 31, 34]) barrido(t);
  // parte clara (do mayor) y parte de dragones (la menor)
  const AC = [[48, [60, 64, 67, 72]], [45, [57, 60, 64, 69]], [41, [57, 60, 65, 69]], [43, [59, 62, 67, 71]]], OS = [[45, [57, 60, 64, 69]], [41, [53, 57, 60, 65]], [43, [55, 59, 62, 67]], [40, [56, 59, 64, 68]]];
  const DIB = [0, 2, 1, 3, 2, 1, 3, 2]; const tramo = (a, b, ac, o) => { for (let t = a, i = 0; t < b - .01; t += .25, i++) { const comp4 = Math.floor(i / 8) % 4, [bajo, l] = ac[comp4], s = i % 8; if (!(i % 2)) { if (!o || s % 4 === 0) bombo(t, o ? .7 : .6); } if (s % 4 === 2 && i % 2 === 0) palma(t); plato(t + .0, i % 2 ? .09 : .045); if (s % 2 === 0 || s === 5) nota(hz(bajo - (o ? 12 : 12)), t, .3, .34, 'triangle'); marimba(l[DIB[s]] + (o ? 0 : 12), t, o ? .13 : .17, s % 2 ? .3 : -.3); if (s === 0) l.slice(0, 3).forEach(n => nota(hz(n), t, 1.9, o ? .07 : .04, o ? 'sawtooth' : 'triangle')); } };
  tramo(6, 24, AC, false); tramo(26, 34, OS, true); tramo(34.5, 36.5, AC, false); [60, 64, 67, 72].forEach(n => nota(hz(n), 37.5, 1.4, .13, 'triangle'));
  for (const t of [13, 14.25]) { nota(1318, t + .1, .5, .2); nota(1976, t + .22, .6, .17); } [0, 1, 2, 3].forEach(i => nota(500 + i * 130, 17 + i * .25, .13, .24, 'sine', 1000 + i * 150)); nota(900, 9.6, .07, .22); nota(1100, 21.4, .1, .2); nota(1300, 22.55, .1, .2);
  for (const k of [.2, .6, .999]) { ruido(24.4 + 1.1 * k, .09, .5, 'bandpass', 1200); nota(230, 24.4 + 1.1 * k, .1, .4, 'triangle', 120); } golpe(25.5, .9); [69, 72, 76, 81].forEach((n, i) => nota(hz(n), 25.55 + i * .07, 1.2, .15)); [31.75, 32, 32.25, 32.5].forEach((t, i) => nota(hz(76 + [0, 3, 5, 8][i]), t, .4, .12)); nota(700, 36.35, .11, .32, 'sine', 1200); nota(300, 37, .4, .2, 'sine', 800);
  return x.startRendering();
}

const cargarImg = async o => Object.fromEntries(await Promise.all(Object.entries(o).map(async ([k, u]) => { const i = new Image(); i.src = u; await i.decode(); return [k, await createImageBitmap(i)]; })));
window.preparar = async o => { window.I = await cargarImg(o); await document.fonts.ready; };
window.cuadro = t => { dibujar(t, window.I); return cv.toDataURL('image/jpeg', .8); };
window.producir = async fps => {
  const { Muxer, ArrayBufferTarget } = Mp4Muxer, son = await audio(), pico = Math.max(...[0, 1].map(n => son.getChannelData(n).reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 }, fastStart: 'in-memory' }); let err;
  const ve = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => { err = e; } }), ae = new AudioEncoder({ output: (k, m) => mux.addAudioChunk(k, m), error: e => { err = e; } });
  ve.configure({ codec: 'avc1.640028', width: W, height: H, bitrate: 3_000_000, framerate: fps }); ae.configure({ codec: 'mp4a.40.2', numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 });
  const N = son.length, nor = .89 / pico; for (let i = 0; i < N; i += 4800) { const n = Math.min(4800, N - i), d = new Float32Array(n * 2); for (const q of [0, 1]) { const s = son.getChannelData(q); for (let j = 0; j < n; j++) d[q * n + j] = s[i + j] * nor; } const a = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: i / 48000 * 1e6, data: d }); ae.encode(a); a.close(); }
  for (let i = 0; i < DUR * fps; i++) { if (err) throw err; dibujar(i / fps, window.I); const f = new VideoFrame(cv, { timestamp: i / fps * 1e6, duration: 1e6 / fps }); ve.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close(); while (ve.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 2)); }
  await ve.flush(); await ae.flush(); if (err) throw err; mux.finalize(); const b = new Uint8Array(mux.target.buffer); for (let i = 0; i < b.length; i += 3e6) { let s = ''; const z = b.subarray(i, i + 3e6); for (let j = 0; j < z.length; j += 30000) s += String.fromCharCode(...z.subarray(j, j + 30000)); await guardar(btoa(s)); } return { bytes: b.length, pico };
};
