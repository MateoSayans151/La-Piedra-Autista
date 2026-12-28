import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { cambiar, useEstado } from "../estado";
import { usePaleta } from "../tema";
import { Texto } from "./basicos";

/** El cartelito que aparece abajo unos segundos. Se muestra con `avisar("…")`. */
export function Mensajes() {
  const p = usePaleta();
  const mensaje = useEstado(e => e.mensaje);
  useEffect(() => {
    if (!mensaje) return;
    const reloj = setTimeout(() => cambiar({ mensaje: null }), Math.max(4000, mensaje.texto.length * 70));
    return () => clearTimeout(reloj);
  }, [mensaje]);
  if (!mensaje) return null;
  return (
    <View style={{ height: 0, zIndex: 1 }} pointerEvents="none">
      <View style={[e.cartel, { backgroundColor: p.texto }]} accessibilityLiveRegion="polite"><Texto letra="boton" color={p.fondo}>{mensaje.texto}</Texto></View>
    </View>
  );
}

const e = StyleSheet.create({ cartel: { position: "absolute", left: 12, right: 12, bottom: 12, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 14, elevation: 6 } });
