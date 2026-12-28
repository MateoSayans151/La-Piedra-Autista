import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { BotonBorde, BotonIcono, BotonTexto, Chico, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { actualizar, ir } from "../../estado";
import { fechaLinda } from "../../fechas";
import { rpc } from "../../nube";
import { usePaleta } from "../../tema";
import type { Mensaje } from "../../tipos/mensajes";

const A_LA_VISTA = 2;

/** Avisos libres del grupo, arriba de las juntadas. Si no se pueden cargar, queda solo el botón. */
export function Tablon() {
  const p = usePaleta();
  const [todos, setTodos] = useState(false);
  const [borrar, setBorrar] = useState<Mensaje | null>(null);
  const mensajes = useCarga<Mensaje[]>("piedra_mensajes_lista").valor ?? [];
  return (
    <View style={{ gap: 8 }}>
      <BotonBorde ancho texto="Avisar al grupo" alTocar={() => ir({ tipo: "editarMensaje" })} />
      {mensajes.slice(0, todos ? undefined : A_LA_VISTA).map(m => (
        <View key={m.id} style={[e.mensaje, { backgroundColor: p.panel, borderColor: p.linea }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Chico color={p.acento}>{`${m.mio ? "Vos" : m.autor} · ${fechaLinda(m.fecha)}`}</Chico>
            <Texto selectable>{m.texto}</Texto>
          </View>
          {m.borrable && <BotonIcono icono="cerrar" nombre="Borrar aviso" color={p.gris} alTocar={() => setBorrar(m)} />}
        </View>
      ))}
      {mensajes.length > A_LA_VISTA && <BotonTexto texto={todos ? "Ver menos" : `Ver más (${mensajes.length - A_LA_VISTA})`} alTocar={() => setTodos(!todos)} />}
      {borrar && <Confirmar pregunta="¿Borrar este aviso?" detalle="Sale de la lista. A quien ya le llegó la notificación no se le borra." si="Borrar" alCerrar={() => setBorrar(null)}
        que={async () => { await rpc("piedra_mensaje_borrar", { p_id: borrar.id }); actualizar(); }} />}
    </View>
  );
}

const e = StyleSheet.create({
  mensaje: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 12, paddingLeft: 14, paddingRight: 4, paddingVertical: 8, minHeight: 60 }
});
