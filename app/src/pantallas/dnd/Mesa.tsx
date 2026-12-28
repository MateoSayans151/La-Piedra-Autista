import { ScrollView } from "react-native";
import { BotonTexto, Chico, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { hacer, ir, useEstado } from "../../estado";
import { compartirCodigo } from "../../externo";
import { fechaLinda } from "../../fechas";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { Integrante, Miembro } from "../../tipos";

/** Solo para el DM: los usuarios de Foundry y quién es cada uno. */
export function Mesa() {
  const p = usePaleta();
  const dnd = useEstado(e => e.yo?.dnd);
  const miembros = useCarga<Miembro[]>("krabor_miembros_lista").valor ?? [];
  const grupo = useCarga<Integrante[]>("piedra_grupo_lista").valor ?? [];
  if (!dnd) return null;
  const mandarCodigo = (m: Miembro) => hacer("mandar código de D&D", async () => compartirCodigo(
    `Código de ${m.nombre} para la partida de D&D. En La Piedra Autista tocá D&D y pegalo:`, await rpc<string>("krabor_invitar", { p_miembro: m.id })));
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <Tarjeta>
        <Texto letra="titulo">{dnd.mundo}</Texto>
        {!!dnd.sincronizado && <Chico>{`Últimos datos de Foundry: ${fechaLinda(dnd.sincronizado)}`}</Chico>}
      </Tarjeta>
      <Subtitulo>Usuarios de Foundry</Subtitulo>
      {miembros.map(m => {
        const quien = grupo.find(i => i.miembro === m.id);
        return (
          <Tarjeta key={m.id} alTocar={quien && (() => ir({ tipo: "integrante", id: quien.id }))}>
            <Texto>{m.nombre + (m.es_dm ? " (DM)" : "")}</Texto>
            {quien ? <Chico color={p.bien}>{`Es ${quien.nombre}`}</Chico> : <Chico>Sin asignar a nadie del grupo</Chico>}
            {!m.es_dm && <BotonTexto texto="Mandar código de D&D" alTocar={() => mandarCodigo(m)} />}
          </Tarjeta>
        );
      })}
      <Chico>Quien use un código entra como ese usuario. También podés asignarlo sin código: Grupo, tocá su nombre y elegí su usuario de Foundry.</Chico>
    </ScrollView>
  );
}
