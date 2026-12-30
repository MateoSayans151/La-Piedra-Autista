import { Animated, StyleSheet } from "react-native";
import Svg, { Ellipse, Polygon } from "react-native-svg";
import { ALTO, ANCHO, Letras, Telon, acelera, avance, curva, frena, suave, type Escena, type Estilo } from "../../componentes/Telon";
import { coloresPiedra, paletas } from "../../tema";

/** La animación con la que arranca La Piedra: cae la piedra y entra el nombre. Es la portada del video, más rápida. Los tiempos van en segundos. */
const GOLPE = 0.4;       // la piedra llega al piso
const SUBE = 0.65;       // sube para hacerle lugar al nombre
const LA_PIEDRA = 0.8;
const AUTISTA = 1.05;
const LEMA = 1.3;
const FIN = 1.95;        // empieza la salida

const { fuerte: AMARILLO, texto: NEGRO, acento: TIERRA } = paletas.piedra;

const PISO = 1400, SUBIDA = 190;
const PIEDRA = { ancho: 560, alto: 482 };

export function Entrada() {
  return (
    <Telon fin={FIN} fondo={AMARILLO} armar={armar}>
      {({ temblor, sombra, piedra, pedacitos, palabras, lema }, m) => (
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
          <Letras texto="LA PIEDRA" y={415} tamano={176} color={NEGRO} letra={{ fontWeight: "900" }} m={m} estilo={palabras[0]} />
          <Letras texto="AUTISTA" y={590} tamano={176} color={NEGRO} letra={{ fontWeight: "900" }} m={m} estilo={palabras[1]} />
          <Letras texto="La app del grupo" y={1375} tamano={66} color={NEGRO} letra={{ fontWeight: "500" }} m={m} estilo={lema} />
        </Animated.View>
      )}
    </Telon>
  );
}

/** Los movimientos de cada cosa. Se arman una sola vez, al abrir. */
function armar({ t, salida, m, pantalla }: Escena) {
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

const e = StyleSheet.create({ suelto: { position: "absolute" } });
