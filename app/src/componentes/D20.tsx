import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Texto } from "./basicos";

/** El dado de 20 caras del video. Los puntos están medidos con radio 1: seis del borde y tres de la cara del frente. */
const borde = Array.from({ length: 6 }, (_, i) => [Math.sin(i * Math.PI / 3), -Math.cos(i * Math.PI / 3)]);
const cara = [[0, -0.56], [0.5, 0.3], [-0.5, 0.3]];
const ARISTAS = [[0, 0], [1, 0], [5, 0], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2]];

const n = (x: number) => (x * 100).toFixed(1);
const vuelta = (puntos: number[][]) => `M${puntos.map(([x, y]) => `${n(x)},${n(y)}`).join(" L")}z`;
const CONTORNO = vuelta(borde), FRENTE = vuelta(cara);
const LINEAS = ARISTAS.map(([b, c]) => `M${n(borde[b][0])},${n(borde[b][1])} L${n(cara[c][0])},${n(cara[c][1])}`).join(" ");

type Props = { lado: number; borde: string; fondo: string; brillo?: string; numero?: string; style?: StyleProp<ViewStyle> };

export function D20({ lado, borde: color, fondo, brillo = fondo, numero, style }: Props) {
  return (
    <View style={[{ width: lado, height: lado }, style]}>
      <Svg width={lado} height={lado} viewBox="-105 -105 210 210">
        <Path d={CONTORNO} fill={fondo} />
        <Path d={FRENTE} fill={brillo} />
        <Path d={`${CONTORNO} ${FRENTE} ${LINEAS}`} fill="none" stroke={color} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
      {numero !== undefined && <NumeroD20 lado={lado} color={color}>{numero}</NumeroD20>}
    </View>
  );
}

/** El número de la cara del frente. Va aparte del dibujo para que la animación pueda cambiarlo mientras gira. */
export function NumeroD20({ lado, color, children }: { lado: number; color: string; children: string }) {
  const tamano = lado * 0.19;
  return (
    <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Texto allowFontScaling={false} color={color} style={{ fontSize: tamano, lineHeight: tamano * 1.2, fontWeight: "700", marginTop: lado * 0.02 }}>{children}</Texto>
    </View>
  );
}
