import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { Chico, Texto } from "../../componentes/basicos";
import { limitar, useCuadros, useNativeDriver, vibrar } from "./ayudas";
import { JUEGOS } from "./juegos";
import { Marcador, Partida, type Manejo } from "./Partida";
import { COLORES, Piedra } from "./piedras";
import { ZonaToque, useTeclas } from "./toque";

const ANCHO = 0.5;             // la primera piedra, en partes del ancho de la pantalla
const MINIMO = 7;              // si queda más finita que esto, se cayó
const DESCANSO = 160;          // milésimas entre una piedra y la otra
const RACHA = 3;               // desde cuántas justas seguidas se agranda
/** Anchos de pantalla por segundo. La base cuenta con que cada piedra tarda medio segundo o más (`arcade_al_creible`). */
const velocidad = (n: number) => Math.min(1.2, 0.5 + 0.022 * n);

type Puesta = { id: number; x: number; ancho: number; dorada: boolean; cortes: { izquierda: boolean; derecha: boolean } };
type Caida = { id: number; x: number; y: number; ancho: number; semilla: number; lado: number; cortes: Puesta["cortes"] };
const ENTERA = { izquierda: false, derecha: false };

export const Apilar = () => <Partida juego="apilar">{m => <Medir {...m} />}</Partida>;

/** Las cuentas se hacen con el tamaño de la pantalla: se mide antes de empezar. */
function Medir(m: Manejo) {
  const [lugar, setLugar] = useState<{ ancho: number; alto: number } | null>(null);
  return (
    <View style={{ flex: 1, overflow: "hidden" }} onLayout={({ nativeEvent: { layout: l } }) => setLugar(antes => antes ?? { ancho: l.width, alto: l.height })}>
      {lugar && <Juego {...m} {...lugar} />}
    </View>
  );
}

function Juego({ corriendo, quieto, mejor, terminar, ancho: w, alto: h }: Manejo & { ancho: number; alto: number }) {
  const alta = Math.round(limitar(h / 17, 28, 44));       // el alto de cada piedra
  const piso = Math.round(h * 0.16);
  const entran = Math.floor((h * 0.5 - piso) / alta);     // cuántas se ven antes de que la torre empiece a bajar
  const base = w * ANCHO;

  const [torre, setTorre] = useState<Puesta[]>(() => [{ id: 0, x: (w - base) / 2, ancho: base, dorada: false, cortes: ENTERA }]);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [caidas, setCaidas] = useState<Caida[]>([]);
  const [volando, setVolando] = useState(true);           // false = la torre se cayó, o la próxima todavía no salió
  const [x] = useState(() => new Animated.Value(-base));
  const [baja] = useState(() => new Animated.Value(0));
  const donde = useRef({ x: -base, hacia: 1, descanso: 0 });
  const perdio = useRef(false);

  const arriba = torre.at(-1)!;
  const n = arriba.id + 1;                                // la que está en el aire es la número n; la 0 es la del piso
  const alturaDe = (i: number) => piso + i * alta;        // desde abajo

  useCuadros(corriendo && !perdio.current, ms => {
    const d = donde.current;
    if (d.descanso > 0) { d.descanso -= ms; if (d.descanso <= 0) setVolando(true); return; }
    // Va y viene saliendo hasta la mitad por cada costado
    const desde = -arriba.ancho * 0.6, hasta = w - arriba.ancho * 0.4;
    d.x += d.hacia * velocidad(n) * w * ms / 1000;
    if (d.x > hasta) { d.x = hasta; d.hacia = -1; }
    if (d.x < desde) { d.x = desde; d.hacia = 1; }
    x.setValue(d.x);
  });

  const soltar = () => {
    const d = donde.current;
    if (!corriendo || perdio.current || d.descanso > 0) return;
    const izquierda = Math.max(d.x, arriba.x), derecha = Math.min(d.x + arriba.ancho, arriba.x + arriba.ancho), queda = derecha - izquierda;
    const corrida = d.x - arriba.x;
    const caer = (c: Omit<Caida, "id" | "y" | "semilla">) => setCaidas(l => [...l.slice(-3), { ...c, id: n, y: alturaDe(n), semilla: n }]);

    if (queda < MINIMO) {
      perdio.current = true;
      setVolando(false);
      caer({ x: d.x, ancho: arriba.ancho, lado: Math.sign(corrida) || 1, cortes: ENTERA });
      setTimeout(() => terminar(puntos), 700);
      return;
    }
    let puesta: Puesta;
    if (Math.abs(corrida) <= Math.max(4, w * 0.013)) {
      const seguidas = racha + 1, crece = seguidas >= RACHA ? Math.min(base - arriba.ancho, base * 0.07) : 0;
      puesta = { id: n, x: limitar(arriba.x - crece / 2, 0, w - arriba.ancho - crece), ancho: arriba.ancho + crece, dorada: true, cortes: ENTERA };
      setRacha(seguidas);
      setPuntos(puntos + 2);
      vibrar(25);
    } else {
      const sobraDerecha = corrida > 0;
      puesta = { id: n, x: izquierda, ancho: queda, dorada: false, cortes: { izquierda: !sobraDerecha, derecha: sobraDerecha } };
      caer({ x: sobraDerecha ? derecha : d.x, ancho: Math.abs(corrida), lado: sobraDerecha ? 1 : -1, cortes: { izquierda: sobraDerecha, derecha: !sobraDerecha } });
      setRacha(0);
      setPuntos(puntos + 1);
      vibrar(10);
    }
    setTorre(t => [...t.slice(-20), puesta]);
    // La próxima sale del otro lado
    const hacia = -d.hacia;
    donde.current = { x: hacia === 1 ? -puesta.ancho * 0.6 : w - puesta.ancho * 0.4, hacia, descanso: DESCANSO };
    x.setValue(donde.current.x);
    setVolando(false);
  };
  useTeclas(t => { if (!corriendo || ![" ", "Enter", "ArrowDown"].includes(t)) return false; soltar(); return true; });

  const bajar = Math.max(0, n - entran) * alta;
  useEffect(() => {
    if (quieto) { baja.setValue(bajar); return; }
    const a = Animated.timing(baja, { toValue: bajar, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver });
    a.start();
    return () => a.stop();
  }, [bajar]);

  return (
    <ZonaToque nombre="Tocá para soltar la piedra" alBajar={soltar} style={{ flex: 1, backgroundColor: COLORES.arena }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: baja }] }]} pointerEvents="none">
        <Paisaje ancho={w} alto={h} piso={piso} />
        {[0, 1].map(i => (Math.floor(n / 10) + i) * 10).filter(k => k > 0 && k < n + 6).map(k => (
          <View key={k} style={[e.altura, { bottom: alturaDe(k + 1) }]}><Chico color="#7A5700">{`${k} piedras`}</Chico><View style={e.raya} /></View>
        ))}
        {torre.map(p => <View key={p.id} style={[e.suelto, { left: p.x, bottom: alturaDe(p.id) }]}><Piedra ancho={p.ancho} alto={alta - 1} semilla={p.id} dorada={p.dorada} cortes={p.cortes} /></View>)}
        {volando && (
          <Animated.View style={[e.suelto, { left: 0, bottom: alturaDe(n), transform: [{ translateX: x }] }]}><Piedra ancho={arriba.ancho} alto={alta - 1} semilla={n} /></Animated.View>
        )}
        {caidas.map(c => <Cae key={c.id} caida={c} alta={alta} caer={h * 0.7} quieto={quieto} />)}
        {arriba.dorada && <Justa key={arriba.id} texto={racha >= RACHA ? `¡Justa! ×${racha}` : "¡Justa!"} abajo={alturaDe(n) + alta * 0.6} quieto={quieto} />}
      </Animated.View>
      <Marcador valor={String(puntos)} detalle={mejor === null ? "Todavía sin marca esta semana" : `Tu mejor: ${JUEGOS.apilar.marca(mejor)}`} />
    </ZonaToque>
  );
}

/** El pedazo que sobró, que cae girando. */
function Cae({ caida: c, alta, caer, quieto }: { caida: Caida; alta: number; caer: number; quieto: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => { Animated.timing(t, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver }).start(); }, []);
  const mover = (hasta: number) => t.interpolate({ inputRange: [0, 1], outputRange: [0, quieto ? 0 : hasta] });
  return (
    <Animated.View style={[e.suelto, { left: c.x, bottom: c.y, opacity: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, quieto ? 0 : 1, 0] }), transform: [
      { translateX: mover(c.lado * 46) }, { translateY: Animated.multiply(mover(1), Animated.multiply(t, caer)) },
      { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ["0deg", quieto ? "0deg" : `${c.lado * 75}deg`] }) }] }]}>
      <Piedra ancho={c.ancho} alto={alta - 1} semilla={c.semilla} cortes={c.cortes} />
    </Animated.View>
  );
}

function Justa({ texto, abajo, quieto }: { texto: string; abajo: number; quieto: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => { Animated.timing(t, { toValue: 1, duration: 750, useNativeDriver }).start(); }, []);
  return (
    <Animated.View style={[e.justa, { bottom: abajo, opacity: t.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
      transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, quieto ? 0 : -26] }) }] }]}>
      <Texto letra="titulo" color="#7A5700">{texto}</Texto>
    </Animated.View>
  );
}

/** El sol, los cerros y el piso. Quedan abajo a medida que la torre sube. */
function Paisaje({ ancho: w, alto: h, piso }: { ancho: number; alto: number; piso: number }) {
  const suelo = h - piso;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <Circle cx={w * 0.76} cy={suelo - h * 0.27} r={w * 0.15} fill="#FFDD6B" />
      <Path d={`M0,${suelo} V${suelo - h * 0.12} L${w * 0.2},${suelo - h * 0.2} L${w * 0.42},${suelo - h * 0.08} L${w * 0.66},${suelo - h * 0.17} L${w},${suelo - h * 0.06} V${suelo}z`} fill="#F3DC93" />
      <Path d={`M0,${suelo} H${w} V${h} H0z`} fill="#D9BC6A" /><Path d={`M0,${suelo} H${w} V${suelo + 5} H0z`} fill="#C2A250" />
    </Svg>
  );
}

const e = StyleSheet.create({
  suelto: { position: "absolute" },
  justa: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  altura: { position: "absolute", left: 10, right: 0, height: 18, marginBottom: -9, flexDirection: "row", alignItems: "center", gap: 6 },
  raya: { flex: 1, height: 1, backgroundColor: "#E3C97E" }
});
