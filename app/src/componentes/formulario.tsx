import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import { actualizar, hacer, volver } from "../estado";
import { letras, usePaleta } from "../tema";
import { Boton, BotonTexto, Chico } from "./basicos";
import { Confirmar } from "./dialogos";

/** Pantalla con campos, que se puede deslizar. */
export function Formulario({ children, centrado }: { children: ReactNode; centrado?: boolean }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={centrado ? e.centrado : e.formulario}>{children}</ScrollView>
  );
}

type PropsCampo = Omit<TextInputProps, "value" | "onChangeText"> & { nombre: string; valor: string; alCambiar: (t: string) => void; lineas?: number };

export function Campo({ nombre, valor, alCambiar, lineas = 1, style, ...resto }: PropsCampo) {
  const p = usePaleta();
  const [activo, setActivo] = useState(false);
  return (
    <View style={[{ gap: 4 }, style]}>
      <Chico color={activo ? p.acento : p.gris}>{nombre}</Chico>
      <TextInput value={valor} onChangeText={alCambiar} accessibilityLabel={nombre} multiline={lineas > 1} autoCapitalize="sentences"
        onFocus={() => setActivo(true)} onBlur={() => setActivo(false)} selectionColor={p.acento} cursorColor={p.acento} {...resto}
        style={[letras.normal, e.campo, { color: p.texto, borderColor: activo ? p.acento : p.gris, borderWidth: activo ? 2 : 1, minHeight: lineas > 1 ? 24 + 24 * lineas : 52, textAlignVertical: lineas > 1 ? "top" : "center" }]} />
    </View>
  );
}

/** Botón de guardar: se apaga mientras guarda, vuelve atrás y actualiza la lista. */
export function Guardar({ texto, listo, que }: { texto: string; listo: boolean; que: () => Promise<unknown> }) {
  const [ocupado, setOcupado] = useState(false);
  const guardar = async () => {
    setOcupado(true);
    if (await hacer("guardar", que)) { volver(); actualizar(); } else setOcupado(false);
  };
  return <Boton ancho texto={texto} apagado={!listo || ocupado} alTocar={guardar} />;
}

export function Borrar({ texto, pregunta, detalle, que }: { texto: string; pregunta: string; detalle: string; que: () => Promise<unknown> }) {
  const [preguntar, setPreguntar] = useState(false);
  return (
    <>
      <BotonTexto texto={texto} color={usePaleta().mal} alTocar={() => setPreguntar(true)} />
      {preguntar && <Confirmar pregunta={pregunta} detalle={detalle} si={texto} alCerrar={() => setPreguntar(false)} que={async () => { await que(); volver(); actualizar(); }} />}
    </>
  );
}

const e = StyleSheet.create({
  formulario: { padding: 16, paddingBottom: 40, gap: 14 },
  centrado: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 16 },
  campo: { borderRadius: 6, paddingHorizontal: 14, paddingVertical: 12 }
});
