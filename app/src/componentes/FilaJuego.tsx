import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { usePaleta } from "../tema";
import type { Juego } from "../tipos";
import { Chico, Texto } from "./basicos";
import { FotoJuego } from "./FotoJuego";
import { Icono } from "./iconos";

/** Un juego en un renglón, con su foto. Con `elegido` se comporta como una casilla. */
export function FilaJuego({ juego: g, detalle, colorDetalle, elegido, alTocar, children }: {
  juego: Juego; detalle?: string; colorDetalle?: string; elegido?: boolean; alTocar: () => void; children?: ReactNode;
}) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} accessibilityRole={elegido === undefined ? "button" : "checkbox"} accessibilityState={elegido === undefined ? undefined : { checked: elegido }}
      android_ripple={{ color: p.linea }} style={[e.fila, { backgroundColor: p.panel, borderColor: elegido ? p.acento : p.panel }]}>
      <FotoJuego juego={g} lado={60} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto fuerte>{g.nombre}</Texto>
        {!!detalle && <Chico color={colorDetalle}>{detalle}</Chico>}
        {children}
      </View>
      {elegido && <Icono nombre="tilde" color={p.acento} />}
    </Pressable>
  );
}

const e = StyleSheet.create({ fila: { flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 12, borderWidth: 2, overflow: "hidden" } });
