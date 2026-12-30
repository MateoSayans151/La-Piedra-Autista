import { memo } from "react";
import Svg, { Polygon } from "react-native-svg";
import { coloresPiedra, paletas } from "../../tema";

/* Piedras chatas con caras, como la del ícono. Con ellas están hechos el juego de apilar, el podio y la comida de la viborita. */

type Tono = { cuerpo: string; clara: string; oscura: string };
const TONOS: Tono[] = [
  { cuerpo: coloresPiedra.cuerpo, clara: coloresPiedra.caraClara, oscura: coloresPiedra.caraOscura },
  { cuerpo: "#3B3522", clara: "#665D42", oscura: "#2C2716" },
  { cuerpo: "#5A5038", clara: "#857853", oscura: "#463E2A" }
];
export const DORADA: Tono = { cuerpo: "#F2B705", clara: "#FFDD6B", oscura: "#C98F00" };

/** Un número entre 0 y 1 que siempre es el mismo para la misma piedra. */
const azar = (semilla: number, n: number) => { const x = Math.sin(semilla * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
const puntos = (...p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

type Props = { ancho: number; alto: number; semilla: number; dorada?: boolean; cortes?: { izquierda: boolean; derecha: boolean } };

/** Una piedra. En `cortes`, el lado cortado va recto. */
export const Piedra = memo(function Piedra({ ancho: w, alto: h, semilla, dorada = false, cortes }: Props) {
  const t = dorada ? DORADA : TONOS[semilla % TONOS.length];
  const punta = (n: number, cortado?: boolean) => cortado ? 0 : Math.min(w * 0.2, h * (0.12 + 0.22 * azar(semilla, n)));
  const [ai, bi, ad, bd] = [punta(1, cortes?.izquierda), punta(2, cortes?.izquierda), punta(3, cortes?.derecha), punta(4, cortes?.derecha)];   // arriba y abajo, a izquierda y derecha
  const [mi, md] = [h * (0.4 + 0.25 * azar(semilla, 5)), h * (0.4 + 0.25 * azar(semilla, 6))];
  const [c1, c2] = [w * (0.34 + 0.14 * azar(semilla, 7)), w * (0.6 + 0.14 * azar(semilla, 8))];
  return (
    <Svg width={w} height={h}>
      <Polygon points={puntos([ai, 0], [w - ad, 0], [w, md], [w - bd, h], [bi, h], [0, mi])} fill={t.cuerpo} />
      <Polygon points={puntos([ai, 0], [c1, 0], [c1 * 0.86, h * 0.52], [0, mi])} fill={t.clara} />
      <Polygon points={puntos([c2, h * 0.3], [w - ad, 0], [w, md], [c2 + (w - c2) * 0.35, h * 0.78])} fill={t.oscura} />
    </Svg>
  );
});

/** La piedra del ícono, entera. */
export function PiedraIcono({ ancho }: { ancho: number }) {
  return (
    <Svg width={ancho} height={ancho * 43 / 50} viewBox="29 33 50 43">
      <Polygon points="34,70 29,56 38,40 54,33 70,38 79,54 76,70 62,76 42,76" fill={coloresPiedra.cuerpo} />
      <Polygon points="38,40 54,33 58,48 44,54" fill={coloresPiedra.caraClara} />
      <Polygon points="58,48 70,38 79,54 66,62" fill={coloresPiedra.caraOscura} />
    </Svg>
  );
}

export const COLORES = { amarillo: paletas.piedra.fuerte, negro: paletas.piedra.texto, arena: "#FFF3CC", arenaOscura: "#FBE7A8" };
