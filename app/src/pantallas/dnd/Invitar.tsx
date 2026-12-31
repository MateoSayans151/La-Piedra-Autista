import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Boton, BotonBorde, Chico, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { actualizar, hacer, useMundo } from "../../estado";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { MiMundo, Miembro } from "../../tipos";
import { compartirAcceso } from "./compartir";
import { Sumar, nombreDe } from "./Mesa";

/** Solo para el DM: a quién le falta entrar a este mundo, con un botón para mandarle la invitación por WhatsApp o lo que use. */
export function Invitar() {
  const mundo = useMundo();
  return mundo?.es_dm ? <Lista mundo={mundo} /> : null;
}

function Lista({ mundo }: { mundo: MiMundo }) {
  const p = usePaleta();
  const carga = useCarga<Miembro[]>("krabor_miembros_lista", { p_mundo: mundo.id }, false);   // trae códigos: no queda en el celular
  const [mandados, setMandados] = useState<string[]>([]);
  const [sumar, setSumar] = useState(false);

  const invitar = (m: Miembro) => void hacer("invitar jugador", async () => {
    // Si ya tenía un código sin usar va el mismo: así el mensaje anterior también le sirve
    const codigo = m.codigo ?? await rpc<string>("krabor_invitar", { p_miembro: m.id });
    setMandados(x => [...x, m.id]);
    actualizar();
    await compartirAcceso(codigo, nombreDe(m), mundo.nombre);
  });

  return (
    <Segun carga={carga} vacio="No se pudo abrir la lista.">
      {miembros => {
        const otros = miembros.filter(m => !m.soy_yo), faltan = otros.filter(m => !m.dragones), entraron = otros.filter(m => m.dragones);
        return (
          <ScrollView contentContainerStyle={listas.contenido}>
            <Texto>Mandale a cada uno su invitación en privado: es personal y sirve una sola vez.</Texto>
            {faltan.length > 0 && <Subtitulo>{`Faltan entrar (${faltan.length})`}</Subtitulo>}
            {faltan.map(m => (
              <Tarjeta key={m.id} style={{ gap: 10 }}>
                <View>
                  <Texto fuerte>{nombreDe(m)}</Texto>
                  <Chico>{[m.es_dm ? "Dirige" : "Juega", nombreDe(m) !== m.nombre && `en Foundry es ${m.nombre}`].filter(Boolean).join(" · ")}</Chico>
                </View>
                {mandados.includes(m.id) ? <BotonBorde texto="Mandar de nuevo" alTocar={() => invitar(m)} /> : <Boton texto={`Invitar a ${nombreDe(m)}`} alTocar={() => invitar(m)} />}
              </Tarjeta>
            ))}
            {!faltan.length && <Texto color={p.gris}>{otros.length ? "Ya entraron todos." : "Todavía no hay nadie en este mundo. Sumá a alguien por su nombre."}</Texto>}
            <BotonBorde texto="Sumar a alguien más" alTocar={() => setSumar(true)} />
            {entraron.length > 0 && <>
              <Subtitulo>Ya entraron</Subtitulo>
              <Texto color={p.gris}>{entraron.map(nombreDe).join(", ")}</Texto>
              <Chico>Si alguien cambia de celular, su código está en el engranaje del mundo.</Chico>
            </>}
            {sumar && <Sumar mundo={mundo} alCerrar={() => setSumar(false)} />}
          </ScrollView>
        );
      }}
    </Segun>
  );
}
