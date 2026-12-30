import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon, Rect } from "react-native-svg";
import { cieloDe, nativo, paletaLobo as p, useReducir } from "../../lobo/tema";
import type { Fase, Rol } from "../../lobo/tipos";

/* Los dibujos del Hombre Lobo. Están hechos con caras planas, como la piedra de la app. */

const ALTO = 150, LUNA = 26;

/**
 * El pueblo: una casa por jugador, con la ventana prendida mientras vive. La luna (o el sol) se va tapando a medida que se acaba el tiempo.
 * Todo lo que muestra es público: de noche tiene que verse igual en todos los celulares.
 */
export function Paisaje({ fase, paso, vivos, queda }: { fase: Fase; paso: number; vivos: boolean[]; queda: () => number }) {
  const c = cieloDe(fase);
  const reducir = useReducir();
  const [sube] = useState(() => new Animated.Value(1));
  const [parte, setParte] = useState(queda);
  useEffect(() => { setParte(queda()); const r = setInterval(() => setParte(queda()), 1000); return () => clearInterval(r); }, [queda, paso]);
  useEffect(() => {
    if (reducir) { sube.setValue(1); return; }
    sube.setValue(0);
    Animated.timing(sube, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: nativo }).start();
  }, [c, reducir, sube]);

  const n = vivos.length, ancho = Math.min(26, 372 / Math.max(1, n)), desde = 195 - n * ancho / 2;
  return (
    <View style={{ height: ALTO, backgroundColor: c.cielo, overflow: "hidden" }} aria-hidden importantForAccessibility="no-hide-descendants">
      {!c.sol && <Svg style={StyleSheet.absoluteFill} width="100%" height={ALTO} viewBox="0 0 390 150" preserveAspectRatio="xMidYMax slice">
        {ESTRELLAS.map(([x, y, r], i) => <Polygon key={i} points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} fill="#C9CEEA" opacity={0.7} />)}
      </Svg>}
      <Animated.View style={{ position: "absolute", right: 30, top: 16, opacity: sube, transform: [{ translateY: sube.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }) }] }}>
        <Svg width={LUNA * 2} height={LUNA * 2}>
          <Defs><ClipPath id="disco"><Circle cx={LUNA} cy={LUNA} r={LUNA} /></ClipPath></Defs>
          <Circle cx={LUNA} cy={LUNA} r={LUNA} fill={c.astro} />
          {!c.sol && <G clipPath="url(#disco)">
            <Polygon points="12,14 22,10 26,20 17,25" fill="#E0AC10" /><Polygon points="30,30 40,27 42,37 33,41" fill="#E0AC10" />
          </G>}
          <G clipPath="url(#disco)"><Circle cx={LUNA + LUNA * 2 * parte} cy={LUNA} r={LUNA} fill={c.cielo} opacity={0.86} /></G>
        </Svg>
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height={ALTO} viewBox="0 0 390 150" preserveAspectRatio="xMidYMax slice">
        <Polygon points="-60,150 -60,112 20,82 70,104 132,70 190,108 250,86 318,112 372,88 450,120 450,150" fill={c.lejos} />
        <Polygon points="-60,150 -60,128 60,118 200,126 330,116 450,130 450,150" fill={c.cerca} />
        {vivos.map((vivo, i) => {
          const x = desde + i * ancho + 1, a = ancho - 3, y = 128 - (i * 7 % 3) * 3;   // no todas a la misma altura
          return (
            <G key={i}>
              <Polygon points={`${x},${y} ${x + a / 2},${y - a * 0.62} ${x + a},${y} ${x + a},150 ${x},150`} fill={vivo ? "#2A3262" : "#1A1F3D"} />
              <Rect x={x + a / 2 - a * 0.16} y={y + a * 0.14} width={a * 0.32} height={a * 0.36} fill={vivo ? "#FFC91F" : "#0C0F20"} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
const ESTRELLAS = [[24, 30, 2], [62, 62, 1.5], [96, 22, 1.5], [142, 44, 2.2], [178, 18, 1.4], [214, 52, 1.6], [252, 26, 2], [286, 70, 1.4], [40, 92, 1.3], [120, 80, 1.3], [372, 88, 1.5]];

type Pieza = [tipo: "a" | "b" | "c" | "d", puntos: string];   // a: cuerpo, b: cara clara, c: detalle, d: hueco
/** En una cuadrícula de 48 x 48 */
const EMBLEMAS: Record<Rol, Pieza[]> = {
  lobo: [["a", "8,4 18,14 30,14 40,4 42,24 36,34 24,46 12,34 6,24"], ["b", "8,4 18,14 24,28 12,24 6,24"], ["b", "24,46 18,36 24,32 30,36"], ["c", "13,22 20,25 15,27"], ["c", "35,22 28,25 33,27"], ["d", "21,38 27,38 24,42"]],
  vidente: [["a", "2,24 14,12 34,12 46,24 34,36 14,36"], ["b", "2,24 14,12 34,12 46,24 24,17"], ["d", "24,14 34,24 24,34 14,24"], ["c", "24,18 30,24 24,30 18,24"]],
  medico: [["a", "24,4 42,10 40,30 24,45 8,30 6,10"], ["b", "24,4 24,45 8,30 6,10"], ["c", "21,14 27,14 27,21 34,21 34,27 27,27 27,34 21,34 21,27 14,27 14,21 21,21"]],
  cazador: [["a", "10,6 22,10 32,24 22,38 10,42 24,24"], ["b", "10,6 22,10 32,24 24,24"], ["c", "4,22 36,22 36,17 46,24 36,31 36,26 4,26"]],
  bruja: [["a", "18,4 30,4 30,16 42,36 36,45 12,45 6,36 18,16"], ["b", "18,4 24,4 24,16 14,45 12,45 6,36 18,16"], ["c", "13,30 35,30 39,36 34,42 14,42 9,36"], ["d", "20,34 24,33 23,37"], ["d", "28,36 31,35 31,39"]],
  bufon: [["a", "8,34 4,12 16,22 24,4 32,22 44,12 40,34"], ["b", "8,34 4,12 16,22 24,4 24,34"], ["c", "8,37 40,37 38,44 10,44"], ["c", "2,8 6,8 6,12 2,12"], ["c", "42,8 46,8 46,12 42,12"], ["c", "22,1 26,1 26,5 22,5"]],
  aldeano: [["a", "4,24 24,5 44,24 40,24 40,44 8,44 8,24"], ["b", "4,24 24,5 24,44 8,44 8,24"], ["c", "20,28 28,28 28,44 20,44"]]
};
const COLORES: Record<Rol, [string, string]> = {
  lobo: ["#B4452F", "#D8644A"], vidente: ["#4C63B8", "#6E86DD"], medico: ["#2F7F62", "#47A581"], cazador: ["#8A5A2B", "#B27B43"],
  bruja: ["#6D3F94", "#8F5DBA"], bufon: ["#A33A6B", "#C95B8C"], aldeano: ["#56608F", "#7580B4"]
};

export function Emblema({ rol, tamano = 48 }: { rol: Rol; tamano?: number }) {
  const [a, b] = COLORES[rol];
  const color = { a, b, c: p.fuerte, d: p.fondo };
  return <Svg width={tamano} height={tamano} viewBox="0 0 48 48" aria-hidden>{EMBLEMAS[rol].map(([tipo, puntos], i) => <Polygon key={i} points={puntos} fill={color[tipo]} />)}</Svg>;
}

/** El código QR, siempre negro sobre blanco para que lo lean todas las cámaras. */
export function DibujoQr({ cuadros, lado }: { cuadros: boolean[][]; lado: number }) {
  const n = cuadros.length + 8;   // cuatro cuadraditos de margen
  const camino = useMemo(() => cuadros.map((f, y) => f.map((x, c) => x ? `M${c + 4},${y + 4}h1v1h-1z` : "").join("")).join(""), [cuadros]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Código QR para entrar a la sala" style={{ borderRadius: 10, overflow: "hidden" }}>
      <Svg width={lado} height={lado} viewBox={`0 0 ${n} ${n}`}><Rect width={n} height={n} fill="#FFFFFF" /><Path d={camino} fill="#000000" /></Svg>
    </View>
  );
}
