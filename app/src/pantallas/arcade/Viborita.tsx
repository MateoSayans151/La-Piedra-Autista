import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Path, Polygon } from "react-native-svg";
import { Chico } from "../../componentes/basicos";
import { useCuadros, useNativeDriver, vibrar } from "./ayudas";
import { JUEGOS } from "./juegos";
import { Marcador, Partida, conTeclado, type Manejo } from "./Partida";
import { COLORES } from "./piedras";
import { ZonaToque, useTeclas, type Toque } from "./toque";

const COLUMNAS = 15, FILAS = 17, INICIAL = 3;   // si cambia el tablero, cambiar el tope en `arcade_al_creible` (8-arcade.sql)
const LLENO = COLUMNAS * FILAS - INICIAL;
/** Milésimas por paso: arranca tranquila y se apura con cada piedrita. */
const paso = (puntos: number) => Math.max(80, 165 - 2.5 * puntos);
const DESLIZAR = 16;       // cuánto hay que mover el dedo para doblar

type Punto = { x: number; y: number };
type Lugar = Punto & { id: number };
/** `cuerpo` va de la cola a la cabeza. `salio` es el lugar que la cola acaba de dejar. `avance` va de 0 a 1 en cada paso. */
type Estado = { cuerpo: Lugar[]; salio: Lugar | null; comida: Lugar | null; rumbo: Punto; avance: Animated.Value; choco: boolean };

const iguales = (a: Punto, b: Punto) => a.x === b.x && a.y === b.y;

function ponerComida(cuerpo: Punto[], id: number): Lugar | null {
  const libres: Punto[] = [];
  for (let y = 0; y < FILAS; y++) for (let x = 0; x < COLUMNAS; x++) if (!cuerpo.some(c => c.x === x && c.y === y)) libres.push({ x, y });
  return libres.length ? { ...libres[Math.floor(Math.random() * libres.length)], id } : null;
}
function inicial(): Estado {
  const cuerpo = Array.from({ length: INICIAL }, (_, i) => ({ x: 3 + i, y: 8, id: i }));
  return { cuerpo, salio: null, comida: { x: 11, y: 8, id: 0 }, rumbo: { x: 1, y: 0 }, avance: new Animated.Value(1), choco: false };
}

export const Viborita = () => <Partida juego="viborita">{m => <Juego {...m} />}</Partida>;

function Juego({ corriendo, quieto, mejor, terminar }: Manejo) {
  const [v, setV] = useState(inicial);
  const ultimo = useRef(v);                       // el estado de verdad: los pasos no esperan a que se redibuje
  const pedidos = useRef<Punto[]>([]);            // giros que faltan hacer: hasta dos, así se puede doblar en U rápido
  const junto = useRef(0);
  const [lugar, setLugar] = useState({ ancho: 0, alto: 0 });
  const celda = Math.floor(Math.min(lugar.ancho / COLUMNAS, lugar.alto / FILAS));
  const puntos = v.cuerpo.length - INICIAL;

  const avanzar = () => {
    const { cuerpo, comida, rumbo: antes } = ultimo.current;
    const rumbo = pedidos.current.shift() ?? antes;
    const cabeza = cuerpo.at(-1)!;
    const nueva = { x: cabeza.x + rumbo.x, y: cabeza.y + rumbo.y, id: cabeza.id + 1 };
    const come = comida !== null && iguales(nueva, comida);
    const queda = come ? cuerpo : cuerpo.slice(1);
    const choco = nueva.x < 0 || nueva.y < 0 || nueva.x >= COLUMNAS || nueva.y >= FILAS || queda.some(c => iguales(c, nueva));
    if (choco) {
      ultimo.current = { ...ultimo.current, rumbo, choco: true };
      setTimeout(() => terminar(cuerpo.length - INICIAL), 650);   // un momento para ver contra qué fue
    } else {
      const sigue = [...queda, nueva];
      if (come) vibrar(12);
      ultimo.current = { cuerpo: sigue, salio: come ? null : cuerpo[0], comida: come ? ponerComida(sigue, nueva.id) : comida, rumbo, avance: new Animated.Value(quieto ? 1 : 0), choco: false };
      if (sigue.length - INICIAL === LLENO) { ultimo.current.choco = true; setTimeout(() => terminar(LLENO), 650); }
    }
    setV(ultimo.current);
  };
  useCuadros(corriendo && !v.choco, ms => {
    junto.current += ms;
    const tarda = paso(ultimo.current.cuerpo.length - INICIAL);
    if (junto.current < tarda) return;
    junto.current = Math.min(junto.current - tarda, tarda / 2);
    if (!ultimo.current.choco) avanzar();
  });
  // El movimiento entre un lugar y el otro. Va con un valor nuevo por paso, así lo que ya se dibujó no pega un salto
  useLayoutEffect(() => {
    if (quieto) return;
    const a = Animated.timing(v.avance, { toValue: 1, duration: paso(puntos), easing: Easing.linear, useNativeDriver });
    a.start();
    return () => a.stop();
  }, [v.avance]);

  const doblar = (x: number, y: number) => {
    if (!corriendo) return;
    const antes = pedidos.current.at(-1) ?? ultimo.current.rumbo;
    if (pedidos.current.length < 2 && antes.x !== x && antes.y !== y) pedidos.current.push({ x, y });   // ni para atrás ni para donde ya va
  };
  const dedo = useRef<Punto>({ x: 0, y: 0 });
  const mover = ({ x, y }: Toque) => {
    const dx = x - dedo.current.x, dy = y - dedo.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DESLIZAR) return;
    if (Math.abs(dx) > Math.abs(dy)) doblar(Math.sign(dx), 0); else doblar(0, Math.sign(dy));
    dedo.current = { x, y };   // se puede seguir doblando sin levantar el dedo
  };
  useTeclas(t => {
    const rumbo = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[t];
    if (!rumbo) return false;
    doblar(rumbo[0], rumbo[1]);
    return true;
  });

  return (
    <ZonaToque nombre="Deslizá para doblar" style={{ flex: 1 }} alBajar={t => { dedo.current = t; }} alMover={mover}>
      <Marcador valor={String(puntos)} detalle={mejor === null ? "Todavía sin marca esta semana" : `Tu mejor: ${JUEGOS.viborita.marca(mejor)}`} />
      <View style={{ flex: 1, alignItems: "center" }} onLayout={({ nativeEvent: { layout: l } }) => setLugar({ ancho: l.width - 8, alto: l.height - 40 })}>
        {celda > 0 && (
          <View style={[e.tablero, { width: celda * COLUMNAS, height: celda * FILAS }]}>
            <Baldosas celda={celda} />
            {v.comida && <Comida key={`c${v.comida.id}`} lugar={v.comida} celda={celda} quieto={quieto} />}
            <Vibora v={v} celda={celda} />
          </View>
        )}
        <Chico style={{ marginTop: 10 }}>{conTeclado ? "Usá las flechas del teclado" : "Deslizá el dedo en cualquier parte"}</Chico>
      </View>
    </ZonaToque>
  );
}

const Baldosas = memo(function Baldosas({ celda: c }: { celda: number }) {
  const d = useMemo(() => {
    let r = "";
    for (let y = 0; y < FILAS; y++) for (let x = y % 2; x < COLUMNAS; x += 2) r += `M${x * c},${y * c}h${c}v${c}h${-c}z`;
    return r;
  }, [c]);
  return <Svg width={c * COLUMNAS} height={c * FILAS} style={StyleSheet.absoluteFill}><Path d={d} fill={COLORES.arenaOscura} /></Svg>;
});

function Comida({ lugar, celda: c, quieto }: { lugar: Punto; celda: number; quieto: boolean }) {
  const [t] = useState(() => new Animated.Value(quieto ? 1 : 0));
  useLayoutEffect(() => { Animated.spring(t, { toValue: 1, friction: 5, tension: 160, useNativeDriver }).start(); }, []);
  return (
    <Animated.View style={[e.suelto, { left: lugar.x * c, top: lugar.y * c, transform: [{ scale: t }] }]}>
      <Svg width={c} height={c} viewBox="0 0 24 24">
        <Polygon points="5,18 2.5,11 8,4 16,3 21.5,9 20,17 14,21" fill="#A86F00" /><Polygon points="8,4 16,3 13,10 4.6,11.5" fill="#FFF3CC" /><Polygon points="16,3 21.5,9 20,17 13,10" fill="#7A5700" />
      </Svg>
    </Animated.View>
  );
}

/**
 * La víbora son tramos que unen un lugar con el siguiente. En cada paso solo se agrega el de la cabeza y se saca el de la cola:
 * los del medio no se vuelven a dibujar, así que da lo mismo cuánto mida.
 */
function Vibora({ v, celda }: { v: Estado; celda: number }) {
  const { cuerpo, salio, avance } = v;
  const cabeza = cuerpo.at(-1)!, cuello = cuerpo.at(-2)!;
  return (
    <>
      {salio && <Tramo key={cuerpo[0].id} de={salio} a={cuerpo[0]} celda={celda} sale avance={avance} />}
      {cuerpo.slice(1).map((l, i) => <Tramo key={l.id} de={cuerpo[i]} a={l} celda={celda} avance={l === cabeza ? avance : undefined} />)}
      <Cabeza key={`k${cabeza.id}`} de={cuello} a={cabeza} rumbo={v.rumbo} celda={celda} avance={avance} choco={v.choco} />
    </>
  );
}

/** Un tramo. Sin `avance` está quieto; con `avance` crece desde `de` o, si `sale`, se achica hacia `a`. */
const Tramo = memo(function Tramo({ de, a, celda: c, avance, sale }: { de: Lugar; a: Lugar; celda: number; avance?: Animated.Value; sale?: boolean }) {
  const grueso = Math.round(c * 0.76), borde = (c - grueso) / 2;
  const dx = a.x - de.x, dy = a.y - de.y;
  const caja = { left: Math.min(de.x, a.x) * c + borde, top: Math.min(de.y, a.y) * c + borde, width: grueso + Math.abs(dx) * c, height: grueso + Math.abs(dy) * c, borderRadius: grueso / 2 };
  if (!avance) return <View style={[e.suelto, caja, { backgroundColor: COLORES.negro }]} />;
  const corrido = (n: number) => avance.interpolate({ inputRange: [0, 1], outputRange: sale ? [0, n * c] : [-n * c, 0] });
  return (
    <View style={[e.suelto, caja, { overflow: "hidden" }]}>
      <Animated.View style={{ width: "100%", height: "100%", borderRadius: grueso / 2, backgroundColor: COLORES.negro, transform: [{ translateX: corrido(dx) }, { translateY: corrido(dy) }] }} />
    </View>
  );
});

function Cabeza({ de, a, rumbo, celda: c, avance, choco }: { de: Punto; a: Punto; rumbo: Punto; celda: number; avance: Animated.Value; choco: boolean }) {
  const entre = (desde: number, hasta: number) => avance.interpolate({ inputRange: [0, 1], outputRange: [desde * c, hasta * c] });
  const giro = rumbo.x === 1 ? "0deg" : rumbo.x === -1 ? "180deg" : rumbo.y === 1 ? "90deg" : "270deg";
  return (
    <Animated.View style={[e.suelto, { width: c, height: c, transform: [{ translateX: entre(de.x, a.x) }, { translateY: entre(de.y, a.y) }] }]}>
      <View style={{ width: c, height: c, borderRadius: c / 2, backgroundColor: choco ? "#B3261E" : "#35301F", transform: [{ rotate: giro }] }}>
        <View style={[e.ojo, { width: c * 0.24, height: c * 0.24, left: c * 0.58, top: c * 0.14 }]} />
        <View style={[e.ojo, { width: c * 0.24, height: c * 0.24, left: c * 0.58, top: c * 0.62 }]} />
      </View>
    </Animated.View>
  );
}

const e = StyleSheet.create({
  tablero: { backgroundColor: COLORES.arena, borderRadius: 6, overflow: "hidden" },
  suelto: { position: "absolute" },
  ojo: { position: "absolute", borderRadius: 20, backgroundColor: COLORES.amarillo }
});
