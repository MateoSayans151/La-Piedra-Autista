import { View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { JuegoArcade } from "../../tipos/arcade";
import { COLORES, Piedra, PiedraIcono } from "./piedras";

const miles = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
const puntos = (n: number) => n === 1 ? "1 punto" : `${miles(n)} puntos`;

/** Los juegos del Arcade, en el orden en que se muestran. */
export const JUEGOS: Record<JuegoArcade, { nombre: string; instrucciones: string; compu?: string; marca: (n: number) => string }> = {
  reflejos: {
    nombre: "Reflejos", instrucciones: "Tocá apenas la pantalla se ponga amarilla. Son 5 rondas y vale el promedio: si tocás antes, esa ronda cuenta 1000 ms.",
    compu: "En la compu también sirve la barra espaciadora.", marca: n => `${n} ms`
  },
  viborita: {
    nombre: "Viborita", instrucciones: "Deslizá el dedo para doblar y comé piedritas. Cada una suma un punto y te apura. No choques con los bordes ni con vos.",
    compu: "En la compu, con las flechas.", marca: puntos
  },
  apilar: {
    nombre: "Apilar piedras", instrucciones: "Tocá para soltar la piedra. Lo que sobra se corta. Un punto por piedra, dos si encaja justo, y con tres justas seguidas se agranda.",
    compu: "En la compu también sirve la barra espaciadora.", marca: puntos
  },
  trivia: {
    nombre: "Trivia diaria", instrucciones: "Las mismas 5 preguntas para todos, una sola vez por día. Tenés 15 segundos en cada una: 100 puntos por acertar y hasta 100 más por rapidez.", marca: puntos
  }
};
export const ORDEN = Object.keys(JUEGOS) as JuegoArcade[];

/** El dibujo de cada juego, de 120 x 72. */
export function Dibujo({ juego }: { juego: JuegoArcade }) {
  const { negro, amarillo } = COLORES;
  switch (juego) {
    case "reflejos": return (
      <Svg width={120} height={72} viewBox="0 0 120 72">
        <Path d="M66,4 L38,40 H56 L50,68 L82,28 H63z" fill={negro} />
        <Path d="M66,4 L38,40 H56 L61,28z" fill="#4A4433" />
        <Path d="M22,20 H36 M14,36 H28 M22,52 H36 M88,20 H100 M92,36 H108 M84,52 H98" stroke={negro} strokeWidth={4} strokeLinecap="round" />
      </Svg>);
    case "viborita": return (
      <Svg width={120} height={72} viewBox="0 0 120 72">
        <Path d="M14,56 H44 V20 H72 V46 H84" stroke={negro} strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Circle cx={84} cy={46} r={10} fill={negro} /><Circle cx={87} cy={42} r={2.4} fill={amarillo} /><Circle cx={87} cy={50} r={2.4} fill={amarillo} />
        <Path d="M103,53 L99,46 L104,39 L111,41 L113,49 L109,54z" fill="#A86F00" /><Path d="M99,46 L104,39 L107,46z" fill="#FFF3CC" />
      </Svg>);
    case "apilar": return (
      <View style={{ width: 120, height: 72, alignItems: "center", justifyContent: "flex-end", gap: 1 }}>
        <View style={{ marginLeft: 46, marginBottom: 5 }}><Piedra ancho={44} alto={15} semilla={3} /></View>
        <View style={{ marginLeft: 8 }}><Piedra ancho={44} alto={16} semilla={2} /></View>
        <Piedra ancho={60} alto={16} semilla={4} /><Piedra ancho={74} alto={17} semilla={6} />
      </View>);
    case "trivia": return (
      <View style={{ width: 120, height: 72, alignItems: "center", justifyContent: "center" }}>
        <PiedraIcono ancho={82} />
        <Svg width={36} height={44} viewBox="0 0 36 44" style={{ position: "absolute" }}>
          <Path d="M8,14 C8,2 28,2 28,14 C28,22 18,21 18,30" stroke={amarillo} strokeWidth={6} strokeLinecap="round" fill="none" /><Circle cx={18} cy={39.5} r={3.6} fill={amarillo} />
        </Svg>
      </View>);
  }
}
