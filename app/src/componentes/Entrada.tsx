import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Dimensions, Easing, Platform, Pressable, StyleSheet, View, type TextStyle } from "react-native";
import Svg, { Ellipse, Polygon } from "react-native-svg";
import { abiertaPorAviso, alTocarAviso } from "../avisos";
import { anotarError } from "../errores";
import { coloresPiedra, paletas } from "../tema";

/**
 * La animación con la que arranca la app: cae la piedra, entra el nombre y todo se va para arriba.
 * Es la portada del video, más rápida. Tapa la app, que mientras tanto carga por detrás.
 *
 * Todo depende de un solo reloj, `t`, que va de 0 a FIN en segundos: para cambiar el ritmo alcanza con tocar estos tiempos.
 */
const ESPERA = 0.15;     // antes de empezar, para que la app se arme atrás y no trabe la caída
const GOLPE = 0.4;       // la piedra llega al piso
const SUBE = 0.65;       // sube para hacerle lugar al nombre
const LA_PIEDRA = 0.8;
const AUTISTA = 1.05;
const LEMA = 1.3;
const FIN = 1.95;        // empieza la salida
const SALIDA = 0.4;      // lo que tarda en irse
const TOPE = 4.5;        // pase lo que pase, a los 4,5 s se saca del medio

const { fuerte: AMARILLO, texto: NEGRO, acento: TIERRA } = paletas.piedra;

// Las medidas son las del video: un cuadro de 1080 x 1920 que se achica para entrar en la pantalla.
const ANCHO = 1080, ALTO = 1920, PISO = 1400, SUBIDA = 190;
const PIEDRA = { ancho: 560, alto: 482 };

const useNativeDriver = Platform.OS !== "web";   // el navegador no lo tiene

const limitar = (x: number) => Math.min(1, Math.max(0, x));
/** Cuánto avanzó algo que empieza en `desde` y dura `dura`: de 0 a 1. */
const avance = (t: number, desde: number, dura: number) => limitar((t - desde) / dura);
const acelera = (k: number) => k ** 3;
const frena = (k: number) => 1 - (1 - k) ** 3;
const suave = (k: number) => k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;

/** Pasa una cuenta en función del tiempo a algo que Android puede animar solo, sin esperar al código: la muestrea 60 veces por segundo. */
function curva(t: Animated.Value, desde: number, hasta: number, cuenta: (t: number) => number) {
  const pasos = Math.ceil((hasta - desde) * 60);
  const inputRange = Array.from({ length: pasos + 1 }, (_, i) => desde + (hasta - desde) * i / pasos);
  return t.interpolate({ inputRange, outputRange: inputRange.map(cuenta), extrapolate: "clamp" });
}

let yaSeVio = false;   // vive mientras viva la app: al volver de segundo plano no se repite

export function Entrada() {
  const [visible, setVisible] = useState(() => !yaSeVio && !abiertaPorAviso());
  useEffect(() => { yaSeVio = true; }, []);
  return visible ? <Animacion alTerminar={() => setVisible(false)} /> : null;
}

function Animacion({ alTerminar }: { alTerminar: () => void }) {
  const [t] = useState(() => new Animated.Value(0));
  const [salida] = useState(() => new Animated.Value(0));
  const [dibujo] = useState(() => armar(t, salida));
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
      Animated.timing(t, { toValue: FIN, delay: ESPERA * 1000, duration: FIN * 1000, easing: Easing.linear, useNativeDriver }).start(({ finished }) => { if (finished && sigue) salir(); });
    }).catch(e => { anotarError("entrada", e); cortar(); });
    return () => { sigue = false; clearTimeout(tope); dejarDeEscuchar(); cambio.remove(); t.stopAnimation(); salida.stopAnimation(); };
  }, []);

  const { m, telon, temblor, sombra, piedra, pedacitos, palabras, lema } = dibujo;
  return (
    // Los lectores de pantalla no la ven: van directo a la app, que ya está atrás. Al salir deja pasar los toques.
    <Animated.View style={[StyleSheet.absoluteFill, telon]} pointerEvents={saliendo ? "none" : "auto"}
      importantForAccessibility="no-hide-descendants" aria-hidden>
      <StatusBar style="dark" />
      <Pressable style={e.fondo} onPressIn={salir}>
        <Animated.View style={[{ width: m(ANCHO), height: m(ALTO) }, temblor]}>
          <Animated.View style={[e.suelto, { left: m(ANCHO / 2 - 330), top: m(PISO + 6 - 36) }, sombra]}>
            <Svg width={m(660)} height={m(72)} viewBox="0 0 660 72"><Ellipse cx={330} cy={36} rx={330} ry={36} fill={NEGRO} /></Svg>
          </Animated.View>
          <Animated.View style={[e.suelto, { left: m((ANCHO - PIEDRA.ancho) / 2), top: m(PISO - PIEDRA.alto) }, piedra]}>
            <Svg width={m(PIEDRA.ancho)} height={m(PIEDRA.alto)} viewBox="29 33 50 43">
              <Polygon points="34,70 29,56 38,40 54,33 70,38 79,54 76,70 62,76 42,76" fill={coloresPiedra.cuerpo} />
              <Polygon points="38,40 54,33 58,48 44,54" fill={coloresPiedra.caraClara} />
              <Polygon points="58,48 70,38 79,54 66,62" fill={coloresPiedra.caraOscura} />
            </Svg>
          </Animated.View>
          {pedacitos.map((estilo, i) => (
            <Animated.View key={i} style={[e.suelto, { left: m(ANCHO / 2 - 13), top: m(PISO - 10 - 13), width: m(26), height: m(26), backgroundColor: i % 3 ? NEGRO : TIERRA }, estilo]} />
          ))}
          <Letras texto="LA PIEDRA" y={415} tamano={176} peso="900" m={m} estilo={palabras[0]} />
          <Letras texto="AUTISTA" y={590} tamano={176} peso="900" m={m} estilo={palabras[1]} />
          <Letras texto="La app del grupo" y={1375} tamano={66} peso="500" m={m} estilo={lema} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

type Medida = (n: number) => number;
type Estilo = Animated.WithAnimatedValue<TextStyle>;

/** Un renglón centrado en la altura `y`. No sigue el tamaño de letra del celular, porque es un dibujo. */
function Letras({ texto, y, tamano, peso, m, estilo }: { texto: string; y: number; tamano: number; peso: "500" | "900"; m: Medida; estilo: Estilo }) {
  const alto = tamano * 1.3;
  return (
    <View style={[e.suelto, e.renglon, { top: m(y - alto / 2) }]}>
      <Animated.Text allowFontScaling={false} numberOfLines={1}
        style={[{ color: NEGRO, fontSize: m(tamano), lineHeight: m(alto), fontWeight: peso, textAlign: "center" }, estilo]}>{texto}</Animated.Text>
    </View>
  );
}

/** Los movimientos de cada cosa. Se arman una sola vez, al abrir. */
function armar(t: Animated.Value, salida: Animated.Value) {
  const pantalla = Dimensions.get(Platform.OS === "web" ? "window" : "screen");
  const escala = Math.min(pantalla.width / ANCHO, pantalla.height / ALTO);
  const m: Medida = n => n * escala;
  const alSalir = (hasta: number) => curva(salida, 0, 1, k => acelera(k) * hasta);

  // Arranca con la base pegada al borde de arriba: si saliera de más lejos, casi toda la caída pasaría sin verse.
  const altura = (pantalla.height - m(ALTO)) / 2 + m(PISO) + m(60);
  const caida = curva(t, 0, GOLPE, t => -(1 - acelera(t / GOLPE)) * altura);
  const subida = curva(t, SUBE, SUBE + 0.35, t => -suave(avance(t, SUBE, 0.35)) * m(SUBIDA));
  // Al golpear se aplasta y rebota: lo que pierde de alto lo gana de ancho. En el aire va apenas estirada.
  const alto = (t: number) => { if (t < GOLPE) return 1.12; const g = avance(t, GOLPE, 0.4); return 1 - 0.32 * Math.exp(-g * 5) * Math.cos(g * 14); };
  const sacudon = (t: number) => 20 * (1 - avance(t, GOLPE, 0.4)) ** 2;
  const desdeElGolpe = t.interpolate({ inputRange: [GOLPE - 0.01, GOLPE], outputRange: [0, 1], extrapolate: "clamp" });

  const palabra = (desde: number): Estilo => ({
    opacity: t.interpolate({ inputRange: [desde, desde + 0.06], outputRange: [0, 1], extrapolate: "clamp" }),
    transform: [{ scale: curva(t, desde, desde + 0.2, t => 1.9 - 0.9 * frena(avance(t, desde, 0.2))) }]
  });

  return {
    m,
    telon: { transform: [{ translateY: alSalir(-pantalla.height * 1.1) }] },
    temblor: {
      transform: [
        { translateX: curva(t, GOLPE, GOLPE + 0.4, t => Math.sin(t * 97) * m(sacudon(t))) },
        { translateY: curva(t, GOLPE, GOLPE + 0.4, t => Math.cos(t * 83) * m(sacudon(t))) }
      ]
    },
    sombra: {
      opacity: Animated.multiply(desdeElGolpe, salida.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0] })),
      transform: [{ translateY: subida }]
    },
    piedra: {
      transform: [
        { translateY: Animated.add(Animated.add(caida, subida), alSalir(-m(500))) },
        { translateY: m(PIEDRA.alto / 2) },   // estos dos hacen que se aplaste contra el piso y no contra su centro
        { rotate: salida.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-29deg"] }) },
        { scaleX: curva(t, GOLPE - 0.01, GOLPE + 0.4, t => 2 - alto(t)) },
        { scaleY: curva(t, GOLPE - 0.01, GOLPE + 0.4, alto) },
        { translateY: -m(PIEDRA.alto / 2) }
      ]
    },
    pedacitos: Array.from({ length: 14 }, (_, i): Estilo => {
      const angulo = -Math.PI * (i + 0.5) / 14, fuerza = 900 + (i * 53 % 7) * 130, dura = 0.7;
      const x = m(Math.cos(angulo) * fuerza), y = m(Math.sin(angulo) * fuerza);
      const vuelo = (hasta: number) => t.interpolate({ inputRange: [GOLPE, GOLPE + dura], outputRange: [0, hasta], extrapolate: "clamp" });
      return {
        opacity: t.interpolate({ inputRange: [GOLPE - 0.01, GOLPE, GOLPE + dura], outputRange: [0, 1, 0], extrapolate: "clamp" }),
        transform: [
          { translateX: vuelo(x) },
          { translateY: curva(t, GOLPE, GOLPE + dura, t => { const v = avance(t, GOLPE, dura); return y * v + m(1500) * v * v; }) },
          { rotate: t.interpolate({ inputRange: [GOLPE, GOLPE + dura], outputRange: [`${i}rad`, `${i + 9}rad`], extrapolate: "clamp" }) }
        ]
      };
    }),
    palabras: [palabra(LA_PIEDRA), palabra(AUTISTA)],
    lema: {
      opacity: t.interpolate({ inputRange: [LEMA, LEMA + 0.3], outputRange: [0, 1], extrapolate: "clamp" }),
      transform: [{ translateY: curva(t, LEMA, LEMA + 0.3, t => m(40) * (1 - frena(avance(t, LEMA, 0.3)))) }]
    } satisfies Estilo
  };
}

const e = StyleSheet.create({
  fondo: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: AMARILLO, overflow: "hidden" },   // recortado: si no, el navegador se aleja para mostrar los pedacitos que vuelan
  suelto: { position: "absolute" },
  renglon: { left: -200, right: -200 }   // le sobra lugar: hay celulares con letras más anchas
});
