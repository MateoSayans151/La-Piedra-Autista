import { Pressable, StyleSheet, View } from "react-native";
import { ir } from "../estado";
import { usePaleta } from "../tema";
import type { EntradaWiki } from "../tipos";
import { Texto } from "./basicos";
import { Icono } from "./iconos";

/** Renglón de una lista. El candado marca lo que solo ve el DM. */
export function Fila({ titulo, detalle, secreto, alTocar }: { titulo: string; detalle?: string; secreto: boolean; alTocar: () => void }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} accessibilityRole="button" android_ripple={{ color: p.linea }} style={[e.fila, { backgroundColor: p.panel }]}>
      <View style={{ flex: 1 }}><Texto>{titulo}</Texto>{!!detalle && <Texto letra="chico" color={p.gris} numberOfLines={2}>{detalle}</Texto>}</View>
      {secreto && <View accessible accessibilityLabel="Solo lo ve el DM"><Icono nombre="candado" color={p.gris} tamano={16} /></View>}
    </Pressable>
  );
}

export const FilaEntrada = ({ entrada: x, detalle }: { entrada: EntradaWiki; detalle?: string }) =>
  <Fila titulo={x.titulo} detalle={detalle} secreto={x.secreto} alTocar={() => ir({ tipo: "entrada", id: x.id, titulo: x.titulo })} />;

const e = StyleSheet.create({ fila: { flexDirection: "row", alignItems: "center", borderRadius: 10, paddingHorizontal: 16, paddingVertical: 13, overflow: "hidden" } });
