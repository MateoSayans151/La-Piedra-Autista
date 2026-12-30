import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, AppState, Dimensions, Easing, Platform, Pressable, StyleSheet, View, type TextStyle } from "react-native";
import { abiertaPorAviso, alTocarAviso } from "../avisos";
import { anotarError } from "../errores";

/**
 * El motor de las animaciones de entrada: tapa la app, que mientras tanto carga por detrás, y al final se va para arriba.
 * Lo que se ve lo pone el Entrada.tsx de cada app (src/apps). Se saltea tocando, al abrir desde un aviso o si el celular pide menos movimiento.
 *
 * Todo depende de un solo reloj, `t`, en segundos, y de otro para la salida, que va de 0 a 1.
 */
const ESPERA = 0.15;     // antes de empezar, para que la app se arme atrás y no trabe el comienzo
const SALIDA = 0.4;      // lo que tarda en irse
const TOPE = 4.5;        // pase lo que pase, a los 4,5 s se saca del medio

// Las medidas son las del video: un cuadro de 1080 x 1920 que se achica para entrar en la pantalla.
export const ANCHO = 1080, ALTO = 1920;

const useNativeDriver = Platform.OS !== "web";   // el navegador no lo tiene

const limitar = (x: number) => Math.min(1, Math.max(0, x));
/** Cuánto avanzó algo que empieza en `desde` y dura `dura`: de 0 a 1. */
export const avance = (t: number, desde: number, dura: number) => limitar((t - desde) / dura);
export const acelera = (k: number) => k ** 3;
export const frena = (k: number) => 1 - (1 - k) ** 3;
export const suave = (k: number) => k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;

/** Pasa una cuenta en función del tiempo a algo que Android puede animar solo, sin esperar al código: la muestrea 60 veces por segundo. */
export function curva(t: Animated.Value, desde: number, hasta: number, cuenta: (t: number) => number) {
  const pasos = Math.ceil((hasta - desde) * 60);
  const inputRange = Array.from({ length: pasos + 1 }, (_, i) => desde + (hasta - desde) * i / pasos);
  return t.interpolate({ inputRange, outputRange: inputRange.map(cuenta), extrapolate: "clamp" });
}

export type Medida = (n: number) => number;
export type Estilo = Animated.WithAnimatedValue<TextStyle>;
/** Lo que recibe cada entrada para armar sus movimientos. `m` pasa una medida del video a la pantalla. */
export type Escena = { t: Animated.Value; salida: Animated.Value; m: Medida; pantalla: { width: number; height: number } };

let yaSeVio = false;   // vive mientras viva la app: al volver de segundo plano no se repite

type Props<D> = { fin: number; fondo: string; oscuro?: boolean; armar: (e: Escena) => D; children: (dibujo: D, m: Medida) => ReactNode };

/** `fin`: cuándo empieza a irse. `armar` se llama una sola vez, al abrir. */
export function Telon<D>(props: Props<D>) {
  const [visible, setVisible] = useState(() => !yaSeVio && !abiertaPorAviso());
  useEffect(() => { yaSeVio = true; }, []);
  return visible ? <Animacion {...props} alTerminar={() => setVisible(false)} /> : null;
}

function Animacion<D>({ fin, fondo, oscuro = false, armar, children, alTerminar }: Props<D> & { alTerminar: () => void }) {
  const [{ t, salida, m, dibujo, telon }] = useState(() => {
    const t = new Animated.Value(0), salida = new Animated.Value(0);
    const pantalla = Dimensions.get(Platform.OS === "web" ? "window" : "screen");
    const escala = Math.min(pantalla.width / ANCHO, pantalla.height / ALTO);
    const m: Medida = n => n * escala;
    return { t, salida, m, dibujo: armar({ t, salida, m, pantalla }), telon: { transform: [{ translateY: curva(salida, 0, 1, k => -acelera(k) * pantalla.height * 1.1) }] } };
  });
  const [saliendo, setSaliendo] = useState(false);
  const yaSale = useRef(false);

  const salir = () => {
    if (yaSale.current) return;   // la tocaron justo cuando terminaba
    yaSale.current = true;
    setSaliendo(true);
    Animated.timing(salida, { toValue: 1, duration: SALIDA * 1000, easing: Easing.linear, useNativeDriver }).start(alTerminar);
  };

  useEffect(() => {
    let sigue = true;
    const cortar = () => { sigue = false; alTerminar(); };
    const tope = setTimeout(cortar, TOPE * 1000);
    const dejarDeEscuchar = alTocarAviso(cortar);
    const cambio = AppState.addEventListener("change", s => { if (s === "background") cortar(); });
    AccessibilityInfo.isReduceMotionEnabled().then(reducir => {
      if (!sigue) return;
      if (reducir) return cortar();
      Animated.timing(t, { toValue: fin, delay: ESPERA * 1000, duration: fin * 1000, easing: Easing.linear, useNativeDriver }).start(({ finished }) => { if (finished && sigue) salir(); });
    }).catch(e => { anotarError("entrada", e); cortar(); });
    return () => { sigue = false; clearTimeout(tope); dejarDeEscuchar(); cambio.remove(); t.stopAnimation(); salida.stopAnimation(); };
  }, []);

  return (
    // Los lectores de pantalla no la ven: van directo a la app, que ya está atrás. Al salir deja pasar los toques.
    <Animated.View style={[StyleSheet.absoluteFill, telon]} pointerEvents={saliendo ? "none" : "auto"}
      importantForAccessibility="no-hide-descendants" aria-hidden>
      <StatusBar style={oscuro ? "light" : "dark"} />
      <Pressable style={[e.fondo, { backgroundColor: fondo }]} onPressIn={salir}>{children(dibujo, m)}</Pressable>
    </Animated.View>
  );
}

type PropsLetras = { texto: string; y: number; tamano: number; color: string; m: Medida; estilo: Estilo; letra: TextStyle };

/** Un renglón centrado en la altura `y`. No sigue el tamaño de letra del celular, porque es un dibujo. */
export function Letras({ texto, y, tamano, color, m, estilo, letra }: PropsLetras) {
  const alto = tamano * 1.3;
  return (
    <View style={[e.suelto, e.renglon, { top: m(y - alto / 2) }]}>
      <Animated.Text allowFontScaling={false} numberOfLines={1}
        style={[{ color, fontSize: m(tamano), lineHeight: m(alto), textAlign: "center" }, letra, estilo]}>{texto}</Animated.Text>
    </View>
  );
}

const e = StyleSheet.create({
  fondo: { flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" },   // recortado: si no, el navegador se aleja para mostrar los pedacitos que vuelan
  suelto: { position: "absolute" },
  renglon: { left: -200, right: -200 }   // le sobra lugar: hay celulares con letras más anchas
});
