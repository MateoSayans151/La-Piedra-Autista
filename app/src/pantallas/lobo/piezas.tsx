import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native";
import { Chico, Texto } from "../../componentes/basicos";
import { paletaLobo as p } from "../../lobo/tema";
import type { Jugador, Vista } from "../../lobo/tipos";
import { ROLES } from "../../lobo/reglas";
import { Emblema } from "./dibujos";

/** Título en bloque, como el nombre de la app en la animación de entrada. */
export function Titulo({ children, tamano = 30, style }: { children: ReactNode; tamano?: number; style?: StyleProp<TextStyle> }) {
  return <Text accessibilityRole="header" style={[{ color: p.texto, fontSize: tamano, lineHeight: tamano * 1.12, fontWeight: "900", letterSpacing: -0.5 }, style]}>{children}</Text>;
}

/** Lo que falta para que termine la fase. */
export function Reloj({ faltan, pausa }: { faltan: () => number | null; pausa: boolean }) {
  const [s, setS] = useState(faltan);
  useEffect(() => { setS(faltan()); const r = setInterval(() => setS(faltan()), 250); return () => clearInterval(r); }, [faltan]);
  if (s === null) return null;
  const t = Math.ceil(s);
  return <Text style={e.reloj} accessibilityLabel={`Quedan ${t} segundos`}>{pausa ? "En pausa" : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`}</Text>;
}

export const nombreDe = (v: Vista, n: number | null | undefined) => v.jugadores.find(j => j.n === n)?.nombre ?? "alguien";

/**
 * Los jugadores, para elegir a uno. De noche es IGUAL para todos los roles: no se apaga ni se marca a nadie, porque quien mire de reojo
 * se enteraría. Si alguien no se puede elegir, lo dice la base con el mismo mensaje para todos.
 */
export function Fichas({ vista: v, eleccion, alElegir, conNadie, solo }: { vista: Vista; eleccion?: number | null; alElegir?: (n: number) => void; conNadie?: boolean; solo?: "vivos" }) {
  const lista = v.jugadores.filter(j => j.juega && (solo !== "vivos" || j.vivo));
  const columnas = lista.length > 10 ? 3 : 2;
  return (
    <View style={e.fichas} accessibilityRole={alElegir ? "radiogroup" : undefined}>
      {lista.map(j => <Ficha key={j.n} jugador={j} yo={j.n === v.yo.n} columnas={columnas} elegida={eleccion === j.n} alTocar={alElegir && j.vivo ? () => alElegir(j.n) : undefined} />)}
      {conNadie && alElegir && (
        <Pressable onPress={() => alElegir(0)} accessibilityRole="radio" accessibilityState={{ checked: eleccion === 0 }} style={[e.ficha, { flexBasis: "100%", justifyContent: "center" }, eleccion === 0 && e.elegida]}>
          <Texto fuerte color={eleccion === 0 ? p.sobreFuerte : p.gris}>Nadie</Texto>
        </Pressable>
      )}
    </View>
  );
}

function Ficha({ jugador: j, yo, columnas, elegida, alTocar }: { jugador: Jugador; yo: boolean; columnas: number; elegida: boolean; alTocar?: () => void }) {
  const color = elegida ? p.sobreFuerte : j.vivo ? p.texto : p.gris;
  const detalle = !j.esta ? "se fue" : !j.vivo ? (j.rol ? ROLES[j.rol].nombre : "murió") : !j.conectado ? "sin señal" : yo ? "vos" : "";
  const adentro = <>
    {j.rol && !j.vivo && <Emblema rol={j.rol} tamano={24} />}
    <View style={{ flexShrink: 1 }}>
      <Text numberOfLines={1} style={[e.nombre, columnas === 3 && { fontSize: 14 }, { color }, !j.vivo && { textDecorationLine: "line-through" }]}>{j.nombre}</Text>
      {!!detalle && <Chico color={elegida ? p.sobreFuerte : p.gris}>{detalle}</Chico>}
    </View>
  </>;
  const estilo = [e.ficha, { flexBasis: columnas === 3 ? "30%" as const : "46%" as const, minHeight: columnas === 3 ? 54 : 62 }, !j.vivo && e.muerta, elegida && e.elegida];
  return alTocar
    ? <Pressable onPress={alTocar} accessibilityRole="radio" accessibilityState={{ checked: elegida }} accessibilityLabel={j.nombre} style={estilo}>{adentro}</Pressable>
    : <View style={estilo}>{adentro}</View>;
}

/** Renglón con un dibujito, para las listas de lo que pasó. */
export function Renglon({ children, icono }: { children: ReactNode; icono?: ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>{icono ?? <View style={e.punto} />}<Text style={e.renglon}>{children}</Text></View>;
}

export function Panel({ titulo, children, abierto = true }: { titulo: string; children: ReactNode; abierto?: boolean }) {
  const [ver, setVer] = useState(abierto);
  return (
    <View style={e.panel}>
      <Pressable onPress={() => setVer(!ver)} accessibilityRole="button" accessibilityState={{ expanded: ver }} style={{ flexDirection: "row", alignItems: "center", minHeight: 32 }}>
        <Text style={e.tituloPanel}>{titulo}</Text>
        <Text style={e.signo} aria-hidden>{ver ? "−" : "+"}</Text>
      </Pressable>
      {ver && children}
    </View>
  );
}

const e = StyleSheet.create({
  reloj: { color: p.texto, fontSize: 22, lineHeight: 28, fontWeight: "800", fontVariant: ["tabular-nums"] },
  fichas: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  ficha: { flexGrow: 1, minHeight: 54, borderRadius: 12, borderWidth: 2, borderColor: "transparent", backgroundColor: p.panel, paddingHorizontal: 12, paddingVertical: 5, flexDirection: "row", alignItems: "center", gap: 8 },
  muerta: { backgroundColor: "transparent", borderColor: p.panel },
  elegida: { backgroundColor: p.fuerte, borderColor: p.fuerte },
  nombre: { fontSize: 16, lineHeight: 21, fontWeight: "700" },
  punto: { width: 7, height: 7, marginTop: 9, marginHorizontal: 3, backgroundColor: p.fuerte, transform: [{ rotate: "45deg" }] },
  renglon: { flex: 1, color: p.texto, fontSize: 15, lineHeight: 22 },
  panel: { backgroundColor: p.panel, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  signo: { color: p.gris, fontSize: 22, lineHeight: 24, width: 20, textAlign: "center" },
  tituloPanel: { flex: 1, color: p.acento, fontSize: 16, lineHeight: 24, fontWeight: "700" }
});
