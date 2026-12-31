// «Fotos» inventadas para el álbum: los integrantes son piedras.
const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 1200; const c = cv.getContext('2d');
const el = (x, y, a, b, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.fill(); };
const re = (x, y, w, h, col, r = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const po = (col, ...l) => { c.fillStyle = col; c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); };
// Piedra con cara. x, y = apoyo; w = ancho; tono 0-3; boca: 'risa' | 'o' | 'lisa'
const TON = [['#2b2719', '#574f3a', '#403924'], ['#6b6048', '#94866a', '#574d38'], ['#4a5058', '#737b86', '#3a3f46'], ['#8a5a3c', '#b07b58', '#70472e']];
function pi(x, y, w, tono, boca = 'risa', giro = 0, mira = 0) {
  c.save(); c.translate(x, y); c.rotate(giro); c.scale(w / 50, w / 50); c.translate(-54, -76); const [a, b, d] = TON[tono];
  po(a, [34, 70], [29, 56], [38, 40], [54, 33], [70, 38], [79, 54], [76, 70], [62, 76], [42, 76]); po(b, [38, 40], [54, 33], [58, 48], [44, 54]); po(d, [58, 48], [70, 38], [79, 54], [66, 62]);
  for (const ox of [47, 61]) { el(ox, 56, 4.2, 4.6, '#fff'); el(ox + mira * 1.6, 56.6, 2, 2.2, '#111'); }
  c.strokeStyle = '#fff'; c.lineWidth = 1.7; c.lineCap = 'round';
  if (boca === 'risa') { c.fillStyle = '#fff'; c.beginPath(); c.arc(54, 63.5, 5.4, 0, Math.PI); c.fill(); } else if (boca === 'o') el(54, 67, 2.6, 3.2, '#fff'); else { c.beginPath(); c.moveTo(49, 67); c.lineTo(59, 66); c.stroke(); }
  c.restore();
}
const luces = y => { c.strokeStyle = '#2a2433'; c.lineWidth = 5; c.beginPath(); c.moveTo(-20, y); c.quadraticCurveTo(400, y + 150, 800, y + 20); c.quadraticCurveTo(1200, y + 150, 1620, y); c.stroke(); for (let i = 0; i < 13; i++) { const x = 60 + i * 124, h = x < 800 ? x / 800 : (x - 800) / 800, yy = y + 4 * h * (1 - h) * 85 + 26; const g = c.createRadialGradient(x, yy, 4, x, yy, 70); g.addColorStop(0, 'rgba(255,224,130,.9)'); g.addColorStop(1, 'rgba(255,224,130,0)'); c.fillStyle = g; c.fillRect(x - 70, yy - 70, 140, 140); el(x, yy, 13, 17, '#fff3c4'); } };
const FOTOS = [
  () => { // asado
    const g = c.createLinearGradient(0, 0, 0, 1200); g.addColorStop(0, '#27325c'); g.addColorStop(1, '#8a5273'); c.fillStyle = g; c.fillRect(0, 0, 1600, 1200); luces(90); re(0, 900, 1600, 300, '#3f5a3a'); re(860, 640, 620, 330, '#7c4a35', 14); re(910, 700, 520, 150, '#241712', 8); for (let i = 0; i < 40; i++) el(930 + i * 12.6, 836 - (i * 37 % 5) * 3, 13, 11, ['#ff7a2f', '#ffb03a', '#d9431f'][i % 3]);
    c.strokeStyle = '#c9c4ba'; c.lineWidth = 7; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(925 + i * 38, 640); c.lineTo(925 + i * 38, 625); c.stroke(); } re(890, 622, 560, 12, '#c9c4ba'); re(920, 575, 200, 48, '#8f3d2b', 22); re(1150, 580, 130, 42, '#a14a30', 20); for (const x of [1300, 1355, 1410]) re(x - 14, 584, 46, 38, '#b5533a', 19);
    c.fillStyle = 'rgba(255,255,255,.13)'; for (const [x, y, r] of [[1120, 500, 60], [1190, 410, 80], [1110, 310, 100]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    pi(330, 1070, 400, 1, 'risa', 0, 1); pi(690, 1090, 330, 0, 'o', 0, 1); re(618, 772, 156, 50, '#fff', 14); el(696, 750, 90, 58, '#fff'); el(646, 760, 48, 44, '#fff'); el(748, 760, 48, 44, '#fff'); },
  () => { // truco en la mesa
    c.fillStyle = '#e9b44c'; c.fillRect(0, 0, 1600, 1200); re(0, 0, 1600, 560, '#d9583b'); re(180, 90, 330, 250, '#f6e7c8', 8); po('#4a8c84', [200, 320], [330, 170], [420, 260], [460, 220], [490, 320]); pi(300, 760, 390, 2, 'lisa', 0, 1); pi(1290, 760, 400, 3, 'risa', 0, -1); pi(800, 700, 340, 1, 'o');
    po('#7a4a2c', [40, 1200], [200, 740], [1400, 740], [1560, 1200]); po('#8f5a37', [95, 1180], [230, 760], [1370, 760], [1505, 1180]);
    const carta = (x, y, g, f) => { c.save(); c.translate(x, y); c.rotate(g); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14; re(-70, -100, 140, 200, '#fffaf0', 14); c.shadowColor = 'transparent'; f(); c.restore(); };
    carta(690, 960, -.2, () => { re(-9, -66, 18, 110, '#4d7fb8', 6); re(-34, 18, 68, 14, '#d6a021', 5); }); carta(860, 930, .12, () => { el(0, 0, 44, 44, '#e2a820'); el(0, 0, 24, 24, '#c98a10'); }); carta(1010, 990, .35, () => { po('#4b8b3b', [-18, 70], [18, 70], [30, -60], [-30, -60]); });
    re(330, 860, 100, 120, '#9ed0dc', 14); el(380, 860, 50, 16, '#e9f7fa'); re(1200, 880, 92, 110, '#e7a93b', 12); el(1246, 878, 52, 20, '#fff6dd'); },
  () => { // fútbol
    c.fillStyle = '#7ec4e6'; c.fillRect(0, 0, 1600, 1200); el(1320, 190, 90, 90, '#ffe37a'); for (const [x, y] of [[300, 170], [820, 120]]) { el(x, y, 120, 44, '#fff'); el(x + 60, y - 34, 70, 44, '#fff'); } re(0, 560, 1600, 640, '#4f9a48'); for (let i = 0; i < 4; i++) po('#5aa953', [i * 420 - 100, 1200], [i * 420 + 110, 1200], [i * 260 + 420, 560], [i * 260 + 300, 560]);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; for (let i = 0; i <= 16; i++) { c.beginPath(); c.moveTo(420 + i * 48, 290); c.lineTo(420 + i * 48, 610); c.stroke(); } for (let i = 0; i <= 7; i++) { c.beginPath(); c.moveTo(420, 290 + i * 45); c.lineTo(1188, 290 + i * 45); c.stroke(); } c.strokeStyle = '#fff'; c.lineWidth = 18; c.strokeRect(415, 282, 780, 332);
    pi(820, 720, 300, 2, 'o', -.35, -1); pi(330, 1080, 430, 0, 'risa', .12, 1); el(1110, 1010, 92, 92, '#fff'); po('#1e1b12', [1110, 970], [1148, 998], [1133, 1042], [1087, 1042], [1072, 998]); for (const [x, y] of [[1110, 922], [1196, 985], [1164, 1084], [1056, 1084], [1024, 985]]) el(x, y, 17, 17, '#1e1b12'); },
  () => { // selfie del grupo
    const g = c.createLinearGradient(0, 0, 0, 1200); g.addColorStop(0, '#3b2a5a'); g.addColorStop(1, '#d1663f'); c.fillStyle = g; c.fillRect(0, 0, 1600, 1200); luces(60); pi(300, 1000, 480, 2, 'risa', -.1); pi(1290, 1010, 520, 3, 'risa', .1); pi(800, 900, 430, 1, 'o'); pi(560, 1290, 620, 0, 'risa', -.06); pi(1090, 1310, 600, 1, 'risa', .08);
    po('#ff5a7a', [760, 560], [815, 330], [880, 556]); el(815, 330, 26, 26, '#ffe37a'); po('#46c2b0', [470, 760], [505, 500], [610, 745]); el(505, 500, 28, 28, '#fff'); for (let i = 0; i < 60; i++) { c.save(); c.translate(i * 271 % 1600, i * 149 % 760); c.rotate(i); re(-10, -5, 20, 10, ['#ffe37a', '#ff5a7a', '#46c2b0', '#fff'][i % 4]); c.restore(); } },
  () => { // torre de piedras a la luz del living
    c.fillStyle = '#2f6f73'; c.fillRect(0, 0, 1600, 1200); re(0, 880, 1600, 320, '#c98d55'); re(980, 90, 460, 480, '#f4d58a', 12); re(1200, 90, 18, 480, '#c98d55'); re(980, 320, 460, 18, '#c98d55'); for (const [i, [w, y]] of [[330, 1050], [280, 800], [230, 588], [180, 412]].entries()) pi(780 + (i % 2 ? 22 : -14), y, w, [0, 2, 3, 1][i], i === 3 ? 'o' : 'lisa', (i % 2 ? .06 : -.05)); pi(250, 1100, 380, 3, 'o', 0, 1); pi(1330, 1100, 400, 0, 'risa', 0, -1); },
  () => { // pizza
    c.fillStyle = '#f2e3c6'; c.fillRect(0, 0, 1600, 1200); for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) re(i * 200, j * 200, 200, 200, '#d9583b'); el(800, 620, 490, 490, '#fff'); el(800, 620, 450, 450, '#c9833f'); el(800, 620, 405, 405, '#f6c445'); for (const [x, y] of [[640, 430], [930, 400], [1060, 640], [900, 850], [620, 810], [540, 620], [790, 630]]) { el(x, y, 62, 62, '#c4412b'); el(x - 14, y - 12, 14, 10, '#dd6a4f'); } c.strokeStyle = '#a86a2e'; c.lineWidth = 7; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4 + .2; c.beginPath(); c.moveTo(800 - Math.cos(a) * 405, 620 - Math.sin(a) * 405); c.lineTo(800 + Math.cos(a) * 405, 620 + Math.sin(a) * 405); c.stroke(); }
    c.save(); c.beginPath(); c.moveTo(800, 620); c.arc(800, 620, 470, .2, .985); c.closePath(); c.clip(); el(800, 620, 480, 480, '#fff'); c.restore(); pi(1420, 1200, 420, 2, 'risa', -.2, -1); pi(170, 330, 330, 1, 'o', .2, 1); }
];
window.una = i => { c.clearRect(0, 0, 1600, 1200); FOTOS[i](); return cv.toDataURL('image/jpeg', .93); };
