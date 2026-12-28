import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { letraDeTitulo, letras, usePaleta } from "../tema";
import { Icono, type NombreIcono } from "./iconos";

/* Las piezas con las que están hechas todas las pantallas. */

const TITULOS = ["enorme", "grande", "titulo", "subtitulo"];

type PropsTexto = TextProps & { letra?: keyof typeof letras; color?: string; fuerte?: boolean };

/** Un texto con la letra y el color de la app. */
export function Texto({ letra = "normal", color, fuerte, style, ...resto }: PropsTexto) {
  const p = usePaleta();
  return <Text {...resto} style={[letras[letra], { color: color ?? p.texto }, TITULOS.includes(letra) && letraDeTitulo(p), fuerte && { fontWeight: "500" }, style]} />;
}

export function Chico({ children, color, style }: { children: ReactNode; color?: string; style?: StyleProp<TextStyle> }) {
  return <Texto letra="chico" color={color ?? usePaleta().gris} style={style}>{children}</Texto>;
}

export function Subtitulo({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Texto letra="subtitulo" color={usePaleta().acento} style={[{ marginTop: 12, marginBottom: 4 }, style]} accessibilityRole="header">{children}</Texto>;
}

type PropsBoton = { texto: string; alTocar: () => void; apagado?: boolean; style?: StyleProp<ViewStyle>; ancho?: boolean };

/** Botón principal, con el color fuerte de la paleta. `ancho` ocupa todo el renglón. */
export function Boton({ texto, alTocar, apagado = false, ancho, style }: PropsBoton) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} disabled={apagado} accessibilityRole="button" accessibilityState={{ disabled: apagado }} android_ripple={{ color: p.linea }}
      style={[e.boton, { backgroundColor: apagado ? p.panelAlto : p.fuerte }, ancho && e.ancho, style]}>
      <Texto letra="boton" color={apagado ? p.gris : p.sobreFuerte} numberOfLines={1}>{texto}</Texto>
    </Pressable>
  );
}

/** Botón con borde, para lo secundario. */
export function BotonBorde({ texto, alTocar, apagado = false, ancho, style }: PropsBoton) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} disabled={apagado} accessibilityRole="button" accessibilityState={{ disabled: apagado }} android_ripple={{ color: p.linea }}
      style={[e.boton, { borderWidth: 1, borderColor: p.linea, opacity: apagado ? 0.5 : 1 }, ancho && e.ancho, style]}>
      <Texto letra="boton" color={p.acento} numberOfLines={1}>{texto}</Texto>
    </Pressable>
  );
}

/** Botón que es solo texto. */
export function BotonTexto({ texto, alTocar, apagado = false, color, style }: PropsBoton & { color?: string }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} disabled={apagado} accessibilityRole="button" accessibilityState={{ disabled: apagado }} android_ripple={{ color: p.linea }}
      style={[e.botonTexto, { opacity: apagado ? 0.5 : 1 }, style]}>
      <Texto letra="boton" color={color ?? p.acento}>{texto}</Texto>
    </Pressable>
  );
}

export function BotonIcono({ icono, nombre, alTocar, color, apagado = false }: { icono: NombreIcono; nombre: string; alTocar: () => void; color?: string; apagado?: boolean }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} disabled={apagado} accessibilityRole="button" accessibilityLabel={nombre} android_ripple={{ color: p.linea, borderless: true, radius: 24 }} style={e.botonIcono}>
      <Icono nombre={icono} color={color ?? p.texto} />
    </Pressable>
  );
}

/** El botón que flota abajo a la derecha. */
export function BotonFlotante({ texto, alTocar }: { texto: string; alTocar: () => void }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} accessibilityRole="button" accessibilityLabel={texto} android_ripple={{ color: p.linea }} style={[e.flotante, { backgroundColor: p.fuerte }]}>
      <Icono nombre="mas" color={p.sobreFuerte} />
      <Texto letra="boton" color={p.sobreFuerte}>{texto}</Texto>
    </Pressable>
  );
}

/** Caja con fondo. Si tiene `alTocar`, se puede tocar. */
export function Tarjeta({ children, alTocar, style }: { children: ReactNode; alTocar?: () => void; style?: StyleProp<ViewStyle> }) {
  const p = usePaleta();
  const estilo = [e.tarjeta, { backgroundColor: p.panel }, style];
  return alTocar
    ? <Pressable onPress={alTocar} accessibilityRole="button" android_ripple={{ color: p.linea }} style={estilo}>{children}</Pressable>
    : <View style={estilo}>{children}</View>;
}

/** Mensaje centrado para cuando no hay nada que mostrar. */
export function Vacio({ texto }: { texto: string }) {
  return <View style={e.vacio}><Texto color={usePaleta().gris} style={{ textAlign: "center" }}>{texto}</Texto></View>;
}

/** Filtro que se puede elegir. */
export function Filtro({ texto, elegido, alTocar }: { texto: string; elegido: boolean; alTocar: () => void }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} accessibilityRole="button" accessibilityState={{ selected: elegido }}
      style={[e.filtro, { borderColor: elegido ? p.elegido : p.linea, backgroundColor: elegido ? p.elegido : "transparent" }]}>
      <Texto letra="boton" color={elegido ? p.sobreElegido : p.gris}>{texto}</Texto>
    </Pressable>
  );
}

/** Una opción de una lista donde se elige una sola. */
export function Opcion({ nombre, detalle, elegida, alTocar }: { nombre: string; detalle?: string; elegida: boolean; alTocar: () => void }) {
  const p = usePaleta();
  return (
    <Pressable onPress={alTocar} accessibilityRole="radio" accessibilityState={{ checked: elegida }} android_ripple={{ color: p.linea }} style={e.opcion}>
      <View style={[e.redondo, { borderColor: elegida ? p.acento : p.gris }]}>{elegida && <View style={[e.punto, { backgroundColor: p.acento }]} />}</View>
      <View style={{ flex: 1 }}><Texto>{nombre}</Texto>{!!detalle && <Chico>{detalle}</Chico>}</View>
    </Pressable>
  );
}

/** Casilla de sí o no. */
export function Casilla({ texto, valor, alCambiar }: { texto: string; valor: boolean; alCambiar: (v: boolean) => void }) {
  const p = usePaleta();
  return (
    <Pressable onPress={() => alCambiar(!valor)} accessibilityRole="checkbox" accessibilityState={{ checked: valor }} style={e.opcion}>
      <View style={[e.cuadro, { borderColor: valor ? p.acento : p.gris, backgroundColor: valor ? p.acento : "transparent" }]}>{valor && <Icono nombre="tilde" color={p.fondo} tamano={16} />}</View>
      <Texto>{texto}</Texto>
    </Pressable>
  );
}

/** El círculo con la inicial de una persona. */
export function Inicial({ nombre }: { nombre: string }) {
  const p = usePaleta();
  return <View style={[e.inicial, { backgroundColor: p.fuerte }]}><Texto letra="titulo" color={p.sobreFuerte}>{nombre.trim().slice(0, 1).toUpperCase()}</Texto></View>;
}

const e = StyleSheet.create({
  boton: { minHeight: 40, borderRadius: 26, paddingHorizontal: 20, alignItems: "center", justifyContent: "center", overflow: "hidden", alignSelf: "flex-start" },
  ancho: { height: 52, alignSelf: "stretch" },
  botonTexto: { minHeight: 44, borderRadius: 22, paddingHorizontal: 12, justifyContent: "center", overflow: "hidden", alignSelf: "flex-start" },
  botonIcono: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  flotante: { position: "absolute", right: 16, bottom: 16, height: 56, borderRadius: 16, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 10, elevation: 4, overflow: "hidden" },
  tarjeta: { borderRadius: 12, padding: 16, gap: 6, overflow: "hidden" },
  vacio: { flex: 1, padding: 32, alignItems: "center", justifyContent: "center" },
  filtro: { minHeight: 36, borderRadius: 8, borderWidth: 1, paddingHorizontal: 14, justifyContent: "center" },
  opcion: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10, overflow: "hidden" },
  redondo: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  punto: { width: 10, height: 10, borderRadius: 5 },
  cuadro: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  inicial: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" }
});
