import { Animated, StyleSheet } from "react-native";
import Svg, { Ellipse } from "react-native-svg";
import { D20, NumeroD20 } from "../../componentes/D20";
import { ALTO, ANCHO, Letras, Telon, avance, curva, frena, type Escena, type Estilo } from "../../componentes/Telon";
import { paletas } from "../../tema";

/** La animación con la que arranca Dragones: entra rodando un dado de 20, saca un 20 y aparece el nombre. Es la escena del dado del video. Los tiempos van en segundos. */
const QUIETO = 0.85;     // el dado cae en el 20
const NOMBRE = 1;
const LEMA = 1.2;
const FIN = 2;           // empieza la salida

const { fondo: NOCHE, panel: PANEL, panelAlto: BRILLO, acento: AMBAR, texto: CLARO, gris: GRIS } = paletas.dnd;

const Y = 1050, LADO = 630;   // dónde queda el dado y cuánto mide
const CARAS = ["7", "13", "4", "18", "9", "2", "16"];   // los números que van pasando
const VUELTAS = 14;           // cuántas veces cambia el número mientras rueda
const RUEDA = 0.75;           // empieza a rodar un poco antes de tiempo cero, así ya se ve en el primer cuadro
const cae = (t: number) => avance(t, QUIETO - RUEDA - 0.1, RUEDA + 0.1);

export function Entrada() {
  return (
    <Telon fin={FIN} fondo={NOCHE} oscuro armar={armar}>
      {({ temblor, resplandor, anillo, chispas, dado, giro, sombra, caras, veinte, nombre, lema }, m) => (
        <Animated.View style={[{ width: m(ANCHO), height: m(ALTO) }, temblor]}>
          <Animated.View style={[e.suelto, redondo(m(LADO * 0.75), m), { backgroundColor: AMBAR }, resplandor]} />
          <Animated.View style={[e.suelto, redondo(m(LADO * 0.5), m), { borderWidth: m(14), borderColor: AMBAR }, anillo]} />
          {chispas.map((estilo, i) => {
            const lado = m(i % 3 ? 16 : 26);
            return <Animated.View key={i} style={[e.suelto, { left: m(ANCHO / 2) - lado / 2, top: m(Y) - lado / 2, width: lado, height: lado, borderRadius: lado / 2, backgroundColor: i % 4 ? AMBAR : CLARO }, estilo]} />;
          })}
          <Animated.View style={[e.suelto, { left: m(ANCHO / 2 - 230), top: m(Y + 322) }, sombra]}>
            <Svg width={m(460)} height={m(48)} viewBox="0 0 460 48"><Ellipse cx={230} cy={24} rx={230} ry={24} fill="#000000" /></Svg>
          </Animated.View>
          <Animated.View style={[e.suelto, { left: m((ANCHO - LADO) / 2), top: m(Y - LADO / 2) }, dado]}>
            <Animated.View style={giro}>
              <D20 lado={m(LADO)} borde={AMBAR} fondo={PANEL} brillo={BRILLO} />
              {CARAS.map((n, i) => <Animated.View key={n} style={[StyleSheet.absoluteFill, caras[i]]}><NumeroD20 lado={m(LADO)} color={AMBAR}>{n}</NumeroD20></Animated.View>)}
              <Animated.View style={[StyleSheet.absoluteFill, veinte]}><NumeroD20 lado={m(LADO)} color={CLARO}>20</NumeroD20></Animated.View>
            </Animated.View>
          </Animated.View>
          <Letras texto="Dragones" y={480} tamano={196} color={AMBAR} letra={{ fontFamily: "serif", fontWeight: "700" }} m={m} estilo={nombre} />
          <Letras texto="Tus mundos, siempre a mano" y={1530} tamano={62} color={GRIS} letra={{ fontFamily: "serif" }} m={m} estilo={lema} />
        </Animated.View>
      )}
    </Telon>
  );
}

/** Un círculo de ese radio, centrado en el dado. */
const redondo = (radio: number, m: Escena["m"]) => ({ left: m(ANCHO / 2) - radio, top: m(Y) - radio, width: radio * 2, height: radio * 2, borderRadius: radio });

/** Los movimientos de cada cosa. Se arman una sola vez, al abrir. */
function armar({ t, salida, m }: Escena) {
  // Prende algo entre dos momentos, sin fundido
  const prendido = (desde: number, hasta: number) => t.interpolate({ inputRange: [desde - 0.001, desde, hasta - 0.001, hasta], outputRange: [0, 1, 1, 0], extrapolate: "clamp" });
  const desdeQueCae = t.interpolate({ inputRange: [QUIETO - 0.001, QUIETO], outputRange: [0, 1], extrapolate: "clamp" });
  const sacudon = (t: number) => t < QUIETO ? 0 : 13 * (1 - avance(t, QUIETO, 0.4)) ** 2;
  const altura = (t: number) => Math.abs(Math.cos(cae(t) * Math.PI * 2.5)) * 400 * (1 - cae(t));   // los piques, cada vez más bajos
  const cuando = (paso: number) => QUIETO - RUEDA - 0.1 + (RUEDA + 0.1) * paso / VUELTAS;            // el momento de cada cambio de número

  return {
    temblor: {
      transform: [
        { translateX: curva(t, QUIETO - 0.02, QUIETO + 0.4, t => Math.sin(t * 97) * m(sacudon(t))) },
        { translateY: curva(t, QUIETO - 0.02, QUIETO + 0.4, t => Math.cos(t * 83) * m(sacudon(t))) }
      ]
    },
    resplandor: {
      opacity: curva(t, QUIETO - 0.02, QUIETO + 0.7, t => t < QUIETO ? 0 : 0.35 * (1 - avance(t, QUIETO, 0.7))),
      transform: [{ scale: curva(t, QUIETO, QUIETO + 0.7, t => 0.6 + 0.4 * frena(avance(t, QUIETO, 0.7))) }]
    },
    anillo: {
      opacity: curva(t, QUIETO - 0.02, QUIETO + 0.7, t => t < QUIETO ? 0 : 1 - avance(t, QUIETO, 0.7)),
      transform: [{ scale: curva(t, QUIETO, QUIETO + 0.7, t => 0.8 + 3 * frena(avance(t, QUIETO, 0.7))) }]
    },
    chispas: Array.from({ length: 18 }, (_, i): Estilo => {
      const angulo = i * Math.PI / 9 + 0.17, lejos = 760 + (i * 53 % 7) * 70, dura = 0.75;
      const vuelo = (de: number) => curva(t, QUIETO, QUIETO + dura, t => m(de) * (250 + (lejos - 250) * frena(avance(t, QUIETO, dura))));
      return {
        opacity: curva(t, QUIETO - 0.02, QUIETO + dura, t => t < QUIETO ? 0 : 1 - avance(t, QUIETO, dura) ** 2),
        transform: [{ translateX: vuelo(Math.cos(angulo)) }, { translateY: vuelo(Math.sin(angulo)) }]
      };
    }),
    dado: {
      transform: [
        { translateX: Animated.add(curva(t, 0, QUIETO, t => -m(790) * (1 - frena(cae(t)))), salida.interpolate({ inputRange: [0, 1], outputRange: [0, m(120)] })) },
        { translateY: curva(t, 0, QUIETO, t => -m(altura(t))) },
        { scale: curva(t, QUIETO - 0.02, QUIETO + 0.5, t => t < QUIETO ? 1 : 1 + 0.14 * Math.exp(-avance(t, QUIETO, 0.5) * 6)) }
      ]
    },
    giro: { transform: [{ rotate: t.interpolate({ inputRange: [0, QUIETO], outputRange: [`${(cae(0) - 1) * 9}rad`, "0rad"], extrapolate: "clamp" }) }] },
    sombra: {
      opacity: curva(t, 0, QUIETO, t => 0.45 * (1 - altura(t) / 500)),
      transform: [{ translateX: curva(t, 0, QUIETO, t => -m(790) * (1 - frena(cae(t)))) }, { scaleX: curva(t, 0, QUIETO, t => 1 - altura(t) / 700) }]
    },
    caras: CARAS.map((_, i): Estilo => ({ opacity: Animated.add(prendido(cuando(i), cuando(i + 1)), prendido(cuando(i + CARAS.length), cuando(i + 1 + CARAS.length))) })),
    veinte: { opacity: desdeQueCae } satisfies Estilo,
    nombre: {
      opacity: t.interpolate({ inputRange: [NOMBRE, NOMBRE + 0.1], outputRange: [0, 1], extrapolate: "clamp" }),
      transform: [{ scale: curva(t, NOMBRE, NOMBRE + 0.25, t => 1.5 - 0.5 * frena(avance(t, NOMBRE, 0.25))) }]
    } satisfies Estilo,
    lema: {
      opacity: t.interpolate({ inputRange: [LEMA, LEMA + 0.3], outputRange: [0, 1], extrapolate: "clamp" }),
      transform: [{ translateY: curva(t, LEMA, LEMA + 0.3, t => m(40) * (1 - frena(avance(t, LEMA, 0.3)))) }]
    } satisfies Estilo
  };
}

const e = StyleSheet.create({ suelto: { position: "absolute" } });
