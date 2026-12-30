import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BotonIcono, Texto } from "./componentes/basicos";
import { Icono, type NombreIcono } from "./componentes/iconos";
import { Mensajes } from "./componentes/Mensajes";
import { ParaCopiar } from "./componentes/ParaCopiar";
import { abrirMundo, actualizar, cambiar, useEstado, verEstado, volver, type Estado, type Pantalla } from "./estado";
import { useHistorial } from "./navegador";
import { usePaleta } from "./tema";

/** El armado de la pantalla que comparten las dos apps: barra de arriba, contenido y pestañas. Qué hay adentro lo dice el Navegacion.tsx de cada una. */

export type Pestana = { nombre: string; icono: NombreIcono; contenido: () => ReactNode };
type Boton = { icono: NombreIcono; nombre: string; alTocar: () => void };

/** El botón atrás de Android y del navegador: cierra lo de arriba, vuelve a la primera pestaña, a la lista de mundos y recién ahí sale de la app. */
function atras(): boolean {
  const { dialogos, pila, mundo, pestana } = verEstado();
  if (dialogos.length) dialogos.at(-1)!();
  else if (pila.length) volver();
  else if (pestana !== 0) cambiar({ pestana: 0 });
  else if (mundo) abrirMundo(null);
  else return false;
  return true;
}
/** Cuántas veces se puede volver antes de salir de la app. Tiene que coincidir con lo que hace `atras`. */
const nivelDe = ({ dialogos, pila, mundo, pestana }: Estado) => dialogos.length + pila.length + Number(pestana !== 0) + Number(mundo !== null);

type Props = {
  titulo: string; detalle?: string;                    // lo que dice arriba, cuando no hay ninguna pantalla abierta encima
  volverA?: Boton; boton?: Boton | null;               // a la izquierda y a la derecha de la barra
  pestanas: Pestana[]; sinPestanas?: ReactNode;        // `sinPestanas` se muestra en lugar de las pestañas
  tituloDe: (p: Pantalla) => string | undefined; contenidoDe: (p: Pantalla) => ReactNode;
};

export function Marco({ titulo, detalle, volverA, boton, pestanas, sinPestanas, tituloDe, contenidoDe }: Props) {
  const p = usePaleta();
  const bordes = useSafeAreaInsets();
  const { pila, mundo, pestana } = useEstado(e => e);
  useEffect(() => { const s = BackHandler.addEventListener("hardwareBackPress", atras); return () => s.remove(); }, []);
  useHistorial(useEstado(nivelDe), atras);

  const arriba = pila.at(-1);
  const izquierda = arriba ? { icono: "atras" as const, nombre: "Volver", alTocar: volver } : volverA;
  const editando = arriba?.tipo.startsWith("editar") || arriba?.tipo === "miNombre" || arriba?.tipo === "arcade";   // ahí actualizar no sirve

  return (
    <View style={{ flex: 1, paddingLeft: bordes.left, paddingRight: bordes.right }}>
      {/* Hombre Lobo ocupa toda la pantalla, con su propia barra */}
      <View style={[e.barra, { backgroundColor: p.barra, paddingTop: bordes.top + 4 }, arriba?.tipo === "lobo" && { display: "none" }]}>
        {izquierda && <BotonIcono {...izquierda} />}
        <View style={{ flex: 1, marginHorizontal: izquierda ? 4 : 12 }}>
          <Texto letra="titulo" numberOfLines={1}>{(arriba ? tituloDe(arriba) : titulo) ?? ""}</Texto>
          {!!detalle && <Texto letra="chico" color={p.acento} numberOfLines={1}>{detalle}</Texto>}
        </View>
        {!editando && <BotonIcono icono="recargar" nombre="Actualizar" alTocar={actualizar} />}
        {!arriba && boton && <BotonIcono {...boton} />}
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {/* Lo de abajo queda montado pero oculto: así, al volver, sigue donde estaba */}
        <View key={`${mundo}-${pestana}`} style={{ flex: 1, display: arriba ? "none" : "flex", paddingBottom: sinPestanas ? bordes.bottom : 0 }}>
          {sinPestanas ?? pestanas[pestana].contenido()}
        </View>
        {pila.map((x, i) => (
          <View key={`${mundo}-${i}-${x.tipo}`} style={{ flex: 1, display: x === arriba ? "flex" : "none", paddingBottom: bordes.bottom }}>{contenidoDe(x)}</View>
        ))}
      </KeyboardAvoidingView>
      <Mensajes />
      <ParaCopiar />

      {!arriba && !sinPestanas && (
        <View style={[e.pestanas, { backgroundColor: p.panel, paddingBottom: bordes.bottom }]} accessibilityRole="tablist">
          {pestanas.map(({ nombre, icono }, i) => (
            <Pressable key={nombre} style={e.pestana} accessibilityRole="tab" accessibilityState={{ selected: i === pestana }} onPress={() => cambiar({ pestana: i })}>
              {/* La clave la dibuja de nuevo al elegirla: si no, Android a veces la deja con las puntas cuadradas */}
              <View key={i === pestana ? "elegida" : "no"} style={[e.pastilla, i === pestana && { backgroundColor: p.elegido }]}><Icono nombre={icono} color={i === pestana ? p.sobreElegido : p.gris} /></View>
              <Texto letra="chico" fuerte color={i === pestana ? p.texto : p.gris} numberOfLines={1}>{nombre}</Texto>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const e = StyleSheet.create({
  barra: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4, paddingBottom: 4 },
  pestanas: { flexDirection: "row" },
  pestana: { flex: 1, alignItems: "center", gap: 4, paddingTop: 12, paddingBottom: 14 },
  pastilla: { width: 60, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" }
});
