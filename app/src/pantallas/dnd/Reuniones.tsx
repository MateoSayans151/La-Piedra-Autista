import { useState } from "react";
import { FlatList, View } from "react-native";
import { Asistencia, Respuestas } from "../../componentes/asistencia";
import { BotonFlotante, BotonTexto, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { actualizar, avisar, ir, useDonde, useEsDm, useMundo } from "../../estado";
import { fechaLinda, separar } from "../../fechas";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { Reunion } from "../../tipos";

export function Reuniones() {
  const esDm = useEsDm();
  const archivado = useMundo()?.archivado === true;
  const propone = esDm && !archivado;
  const carga = useCarga<Reunion[]>("krabor_reuniones_lista", useDonde());
  return (
    <View style={{ flex: 1 }}>
      <Segun carga={carga} vacio={archivado ? "Este mundo está archivado y no quedaron reuniones." : esDm ? "No hay reuniones. Tocá «Proponer» y a todos les llega el aviso." : "Todavía no hay reuniones propuestas."}>
        {todas => {
          const [proximas, pasadas] = separar(todas, 6);
          return (
            <FlatList contentContainerStyle={listas.contenido} data={[...proximas, ...pasadas]} keyExtractor={r => r.id} renderItem={({ item, index }) => (
              <>
                {index === proximas.length && <Subtitulo>Anteriores</Subtitulo>}
                <TarjetaReunion reunion={item} pasada={index >= proximas.length} />
              </>
            )} />
          );
        }}
      </Segun>
      {propone && <BotonFlotante texto="Proponer" alTocar={() => ir({ tipo: "editarReunion", reunion: null })} />}
    </View>
  );
}

function TarjetaReunion({ reunion: r, pasada }: { reunion: Reunion; pasada: boolean }) {
  const p = usePaleta();
  const esDm = useEsDm();
  const [confirmar, setConfirmar] = useState(false);
  const abierta = !r.cancelada && !pasada;
  return (
    <Tarjeta>
      <Texto letra="titulo">{r.titulo}</Texto>
      <Texto color={abierta ? p.acento : p.gris}>{fechaLinda(r.fecha)}</Texto>
      {!!r.lugar && <Texto color={p.gris}>{r.lugar}</Texto>}
      {!!r.notas && <Texto>{r.notas}</Texto>}
      {r.cancelada && <Texto color={p.mal}>Cancelada</Texto>}
      {abierta && <Asistencia mia={r.mi_respuesta} responder={async x => { await rpc("krabor_asistir", { p_reunion: r.id, p_respuesta: x }); actualizar(); }} />}
      {!r.cancelada && <Respuestas gente={r.respuestas} />}
      {esDm && abierta && (
        <View style={{ flexDirection: "row" }}>
          <BotonTexto texto="Editar" alTocar={() => ir({ tipo: "editarReunion", reunion: r })} />
          <BotonTexto texto="Cancelar reunión" color={p.mal} alTocar={() => setConfirmar(true)} />
        </View>
      )}
      {confirmar && <Confirmar pregunta="¿Cancelar la reunión?" detalle="A todos les llega el aviso de que se canceló." si="Sí, cancelarla" alCerrar={() => setConfirmar(false)}
        que={async () => { await rpc("krabor_reunion_cancelar", { p_id: r.id }); actualizar(); avisar("Reunión cancelada. A los demás les llega el aviso."); }} />}
    </Tarjeta>
  );
}
