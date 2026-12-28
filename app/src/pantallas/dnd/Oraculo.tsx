import { useEffect, useRef } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from "react-native";
import { cargarCharla, escribirBorrador, preguntar, useCharla } from "../../charla";
import { BotonIcono, Chico, Filtro, Tarjeta, Texto, Vacio } from "../../componentes/basicos";
import { TextoRico } from "../../componentes/TextoRico";
import { ir, useEstado } from "../../estado";
import { letras, usePaleta } from "../../tema";
import type { Consulta } from "../../tipos";

/** Adentro de un mundo responde sobre ese mundo. Desde la lista de mundos, solo sobre reglas. */
export function Oraculo() {
  const p = usePaleta();
  const lista = useRef<ScrollViewInstance>(null);
  const mundo = useEstado(e => e.mundo);
  const { mensajes, pendiente, error, borrador } = useCharla(mundo);
  const version = useEstado(e => e.version);
  useEffect(() => { void cargarCharla(mundo); }, [version, mundo]);

  // Al llegar algo nuevo, deja a la vista el comienzo de la última pregunta
  const ultima = useRef(0);
  const ver = () => lista.current?.scrollTo({ y: Math.max(0, ultima.current - 8), animated: false });
  useEffect(() => { const reloj = setTimeout(ver, 50); return () => clearTimeout(reloj); }, [mensajes.length, pendiente, error]);

  const vacia = !mensajes.length && pendiente === null && error === null;
  return (
    <View style={{ flex: 1 }}>
      {vacia ? <Vacio texto={mundo
        ? "Preguntale lo que quieras sobre la campaña, tu ficha o las reglas.\n\nPor ejemplo: «¿Qué hace Bola de fuego?»"
        : "Preguntale sobre las reglas, juegues el mundo que juegues.\n\nNo conoce la historia ni los personajes: para eso, entrá al mundo y usá el Oráculo de ahí."} /> : (
        <ScrollView ref={lista} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 12 }}>
          {mensajes.map((m, i) => (
            <View key={m.id} style={{ gap: 12 }} onLayout={i === mensajes.length - 1 ? x => { if (pendiente === null) { ultima.current = x.nativeEvent.layout.y; ver(); } } : undefined}>
              <Pregunta texto={m.pregunta} /><Contestada consulta={m} />
            </View>
          ))}
          {pendiente !== null && (
            <View style={{ gap: 12 }} onLayout={x => { ultima.current = x.nativeEvent.layout.y; ver(); }}>
              <Pregunta texto={pendiente} />
              <Texto color={p.gris}>El Oráculo está consultando… Puede tardar hasta un minuto.</Texto>
            </View>
          )}
          {error !== null && (
            <View onLayout={x => { ultima.current = x.nativeEvent.layout.y; ver(); }}>
              <Tarjeta>
                <Texto color={p.mal}>El Oráculo no pudo responder</Texto>
                <Texto selectable>{error}</Texto>
                <Chico>Tu pregunta quedó escrita abajo: tocá enviar para probar de nuevo.</Chico>
              </Tarjeta>
            </View>
          )}
        </ScrollView>
      )}
      <View style={[e.abajo, { backgroundColor: p.panel }]}>
        <TextInput value={borrador} onChangeText={t => escribirBorrador(mundo, t)} placeholder="Tu pregunta" placeholderTextColor={p.gris} accessibilityLabel="Tu pregunta" multiline rows={Platform.OS === "web" ? 1 : undefined} submitBehavior="submit" returnKeyType="send"
          onSubmitEditing={() => void preguntar(mundo)} selectionColor={p.acento} cursorColor={p.acento} style={[letras.normal, e.campo, { color: p.texto, backgroundColor: p.panelAlto }]} />
        <BotonIcono icono="enviar" nombre="Preguntar" color={borrador.trim() ? p.acento : p.gris} apagado={!borrador.trim() || pendiente !== null} alTocar={() => void preguntar(mundo)} />
      </View>
    </View>
  );
}

function Pregunta({ texto }: { texto: string }) {
  const p = usePaleta();
  return <Texto selectable style={{ alignSelf: "flex-end", marginLeft: 48, borderRadius: 14, overflow: "hidden", backgroundColor: p.panelAlto, paddingHorizontal: 14, paddingVertical: 10 }}>{texto}</Texto>;
}

function Contestada({ consulta: m }: { consulta: Consulta }) {
  return (
    <View style={{ gap: 8 }}>
      <TextoRico texto={m.respuesta} />
      {!!m.fuentes?.length && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {m.fuentes.map(f => <Filtro key={f.id} texto={f.titulo} elegido={false} alTocar={() => ir({ tipo: "entrada", id: f.id, titulo: f.titulo })} />)}
        </View>
      )}
    </View>
  );
}

const e = StyleSheet.create({
  abajo: { flexDirection: "row", alignItems: "center", paddingLeft: 12, paddingRight: 4, paddingVertical: 8 },
  campo: { flex: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, maxHeight: 130 }
});
