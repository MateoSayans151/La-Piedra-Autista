/**
 * Un código QR hecho a mano, para no sumar una librería por un solo dibujo. Alcanza para un enlace corto: versiones 2 a 6, corrección
 * de errores M (aguanta un 15 % tapado) y letras de a un byte. Devuelve los cuadraditos negros, o null si el texto no entra.
 */
const VERSIONES = [null, null, { cada: 28, bloques: 1, correccion: 16 }, { cada: 44, bloques: 1, correccion: 26 }, { cada: 32, bloques: 2, correccion: 18 },
  { cada: 43, bloques: 2, correccion: 24 }, { cada: 27, bloques: 4, correccion: 16 }];

// Cuentas en el cuerpo de 256 elementos que usa la corrección de errores
const EXP: number[] = [], LOG: number[] = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x & 128 ? (x << 1) ^ 0x11D : x << 1; }
const por = (a: number, b: number) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;

function corregir(datos: number[], cuantos: number): number[] {
  let generador = [1];
  for (let i = 0; i < cuantos; i++) generador = [...generador, 0].map((g, j) => g ^ (j ? por(generador[j - 1], EXP[i]) : 0));
  const resto = [...datos, ...Array<number>(cuantos).fill(0)];
  for (let i = 0; i < datos.length; i++) { const f = resto[i]; if (f) generador.forEach((g, j) => { resto[i + j] ^= por(g, f); }); }
  return resto.slice(datos.length);
}

const MASCARAS: ((f: number, c: number) => boolean)[] = [
  (f, c) => (f + c) % 2 === 0, f => f % 2 === 0, (_, c) => c % 3 === 0, (f, c) => (f + c) % 3 === 0, (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0,
  (f, c) => f * c % 2 + f * c % 3 === 0, (f, c) => (f * c % 2 + f * c % 3) % 2 === 0, (f, c) => ((f + c) % 2 + f * c % 3) % 2 === 0
];

export function qr(texto: string): boolean[][] | null {
  const bytes = [...unescape(encodeURIComponent(texto))].map(l => l.charCodeAt(0));
  const version = VERSIONES.findIndex(v => v && bytes.length + 2 <= v.cada * v.bloques);
  if (version < 0) return null;
  const { cada, bloques, correccion } = VERSIONES[version]!;

  // Los datos: modo «bytes», el largo, el texto, y relleno hasta completar
  let bits = "0100" + bytes.length.toString(2).padStart(8, "0") + bytes.map(b => b.toString(2).padStart(8, "0")).join("") + "0000";
  bits = bits.slice(0, cada * bloques * 8);
  bits = bits.padEnd(Math.ceil(bits.length / 8) * 8, "0");
  const datos = (bits.match(/.{8}/g) ?? []).map(b => parseInt(b, 2));
  for (let i = 0; datos.length < cada * bloques; i++) datos.push(i % 2 ? 0x11 : 0xEC);
  const partes = Array.from({ length: bloques }, (_, i) => datos.slice(i * cada, (i + 1) * cada));
  const correcciones = partes.map(d => corregir(d, correccion));
  const intercalar = (l: number[][]) => l[0].flatMap((_, i) => l.map(p => p[i]));
  const flujo = [...intercalar(partes), ...intercalar(correcciones)].map(b => b.toString(2).padStart(8, "0")).join("");

  // Lo fijo: las tres esquinas, la cuarta más chica, las líneas de puntos y el lugar del formato
  const lado = 17 + 4 * version;
  const fijo: (boolean | undefined)[][] = Array.from({ length: lado }, () => Array<boolean | undefined>(lado).fill(undefined));
  const ojo = (f: number, c: number, radio: number) => {
    for (let i = -radio; i <= radio; i++) for (let j = -radio; j <= radio; j++) {
      const d = Math.max(Math.abs(i), Math.abs(j));
      if (fijo[f + i] && c + j >= 0 && c + j < lado) fijo[f + i][c + j] = radio === 2 ? d !== 1 : d !== 2 && d !== 4;
    }
  };
  ojo(3, 3, 4); ojo(3, lado - 4, 4); ojo(lado - 4, 3, 4); ojo(lado - 7, lado - 7, 2);
  for (let i = 8; i < lado - 8; i++) fijo[6][i] = fijo[i][6] = i % 2 === 0;
  const lugares = Array.from({ length: 15 }, (_, i): [number, number][] => [
    i < 6 ? [i, 8] : i < 8 ? [i + 1, 8] : i === 8 ? [8, 7] : [8, 14 - i],
    i < 8 ? [8, lado - 1 - i] : [lado - 15 + i, 8]
  ]);
  lugares.flat().forEach(([f, c]) => { fijo[f][c] = false; });
  fijo[lado - 8][8] = true;

  const armar = (mascara: number) => {
    const m = fijo.map(f => [...f]);
    let k = 0, sube = true;
    for (let c = lado - 1; c > 0; c -= 2, sube = !sube) {
      if (c === 6) c--;
      for (let i = 0; i < lado; i++) for (const cc of [c, c - 1]) {
        const f = sube ? lado - 1 - i : i;
        if (m[f][cc] === undefined) m[f][cc] = (flujo[k++] === "1") !== MASCARAS[mascara](f, cc);
      }
    }
    let formato = mascara << 10;   // el nivel M es 00
    for (let i = 14; i >= 10; i--) if (formato >> i & 1) formato ^= 0x537 << (i - 10);
    formato = (mascara << 10 | formato) ^ 0x5412;
    lugares.forEach((l, i) => l.forEach(([f, c]) => { m[f][c] = (formato >> i & 1) === 1; }));
    return m as boolean[][];
  };
  // De las ocho máscaras, la que deja menos manchas: así la cámara lo lee mejor
  return MASCARAS.map((_, i) => armar(i)).reduce((a, b) => castigo(b) < castigo(a) ? b : a);
}

function castigo(m: boolean[][]): number {
  const n = m.length;
  let total = 0, negros = 0;
  for (const linea of [...m, ...m.map((_, i) => m.map(f => f[i]))]) {
    const t = linea.map(Number).join("");
    for (const [r] of t.matchAll(/0{5,}|1{5,}/g)) total += r.length - 2;
    for (let i = 0; i + 11 <= n; i++) if (["10111010000", "00001011101"].includes(t.slice(i, i + 11))) total += 40;
  }
  m.forEach((fila, f) => fila.forEach((x, c) => {
    if (x) negros++;
    if (f + 1 < n && c + 1 < n && x === fila[c + 1] && x === m[f + 1][c] && x === m[f + 1][c + 1]) total += 3;
  }));
  return total + 10 * Math.floor(Math.abs(negros * 20 / (n * n) - 10));
}
