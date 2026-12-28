import { Image, StyleSheet, View } from "react-native";
import { usePaleta } from "../tema";
import type { Juego } from "../tipos";
import { comoImagen, useFoto } from "./foto";
import { Icono } from "./iconos";

/** La foto cuadrada de un juego. Si no tiene, muestra un dado. */
export function FotoJuego({ juego: g, lado = 72 }: { juego: Pick<Juego, "id" | "nombre" | "foto">; lado?: number }) {
  const p = usePaleta();
  const foto = useFoto(g.id, g.foto);
  return (
    <View style={[e.cuadro, { width: lado, height: lado, backgroundColor: p.panelAlto }]}>
      {foto ? <Image source={{ uri: comoImagen(foto) }} style={{ width: lado, height: lado }} accessibilityLabel={`Foto de ${g.nombre}`} /> : <Icono nombre="dado" color={p.gris} tamano={lado * 0.4} />}
    </View>
  );
}

/** La foto entera, a lo ancho. */
export function FotoGrande({ base64, nombre }: { base64: string; nombre: string }) {
  return <Image source={{ uri: comoImagen(base64) }} resizeMode="contain" style={[e.grande, { backgroundColor: usePaleta().panelAlto }]} accessibilityLabel={`Foto de ${nombre}`} />;
}

const e = StyleSheet.create({
  cuadro: { borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  grande: { width: "100%", height: 240, borderRadius: 12 }
});
