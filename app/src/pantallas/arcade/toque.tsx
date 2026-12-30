import type { ReactNode } from "react";
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";

/** Dónde y cuándo se tocó. `t` está en el mismo reloj que `ahora()`. */
export type Toque = { x: number; y: number; t: number };
export type PropsZona = { alBajar?: (t: Toque) => void; alMover?: (t: Toque) => void; nombre: string; children?: ReactNode; style?: StyleProp<ViewStyle> };

export const ahora = () => performance.now();

function toque({ nativeEvent: n }: GestureResponderEvent): Toque {
  const t = ahora();
  // Android anota cuándo tocaron la pantalla, que es un poco antes de que se entere el código. Se usa si es del mismo reloj
  return { x: n.pageX, y: n.pageY, t: n.timestamp <= t && t - n.timestamp < 300 ? n.timestamp : t };
}

/** Donde se juega: recibe el dedo apenas toca, sin esperar a que lo levante. La versión web está en toque.web.tsx. */
export function ZonaToque({ alBajar, alMover, nombre, children, style }: PropsZona) {
  return (
    <View style={style} accessibilityLabel={nombre} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
      onResponderGrant={e => alBajar?.(toque(e))} onResponderMove={e => alMover?.(toque(e))}>
      {children}
    </View>
  );
}

/** Teclas en la compu. En el celular no hace nada. */
export function useTeclas(_alApretar: (tecla: string) => boolean | void) {}
