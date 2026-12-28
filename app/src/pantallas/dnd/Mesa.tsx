import { useState } from "react";
import { ScrollView, View } from "react-native";
import { BotonBorde, BotonTexto, Chico, Opcion, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { Confirmar, Dialogo } from "../../componentes/dialogos";
import { actualizar, avisar, hacer, ir, useMundo } from "../../estado";
import { compartirCodigo } from "../../externo";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { Integrante, MiMundo, Miembro, Mundo } from "../../tipos";

/** Solo para el DM: los datos del mundo, quiénes juegan y la conexión con Foundry. */
export function Mesa() {
  const mundo = useMundo();
  return mundo && <LaMesa mundo={mundo} />;
}

function LaMesa({ mundo }: { mundo: MiMundo }) {
  const datos = (useCarga<Mundo[]>("krabor_mundos_lista").valor ?? []).find(m => m.id === mundo.id);
  const miembros = useCarga<Miembro[]>("krabor_miembros_lista", { p_mundo: mundo.id }).valor ?? [];
  const grupo = useCarga<Integrante[]>("piedra_grupo_lista").valor ?? [];
  const [sumar, setSumar] = useState(false);

  const libres = miembros.filter(m => !m.manual && !m.persona);   // usuarios de Foundry que todavía no son de nadie
  const afuera = grupo.filter(i => !miembros.some(m => m.integrante === i.id));
  const sumarA = (i: Integrante) => { setSumar(false); void hacer("sumar jugador", async () => { await rpc("krabor_jugador_sumar", { p_mundo: mundo.id, p_integrante: i.id }); actualizar(); avisar(`${i.nombre} ya participa. Le llega el aviso.`); }); };

  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <Tarjeta>
        <Texto letra="titulo">{mundo.nombre}</Texto>
        <Chico>{mundo.sistema_nombre + (mundo.archivado ? " · archivado" : "")}</Chico>
        {!!datos?.descripcion && <Texto>{datos.descripcion}</Texto>}
        {datos && <BotonBorde texto="Editar o archivar" alTocar={() => ir({ tipo: "editarMundo", mundo: datos })} style={{ marginTop: 6 }} />}
      </Tarjeta>
      <Tarjeta alTocar={() => ir({ tipo: "conectar" })}>
        <Texto fuerte>{mundo.conectado ? "Conexión con Foundry" : "Conectar con Foundry"}</Texto>
        <Chico>{mundo.conectado ? "Última subida, clave y pasos." : "Para ver acá los personajes, la historia y los diarios. Es opcional."}</Chico>
      </Tarjeta>

      <Subtitulo>Quiénes juegan</Subtitulo>
      {miembros.filter(m => m.persona).map(m => <Jugador key={m.id} mundo={mundo} miembro={m} libres={libres} />)}
      <BotonBorde texto="Sumar a alguien del grupo" alTocar={() => setSumar(true)} />

      {libres.length > 0 && <>
        <Subtitulo>Usuarios de Foundry sin nadie</Subtitulo>
        <Chico>Emparejalos con quien ya juega, o mandá el código: quien lo use entra a este mundo como ese usuario.</Chico>
        {libres.map(m => (
          <Tarjeta key={m.id}>
            <Texto>{m.nombre + (m.es_dm ? " (DM)" : "")}</Texto>
            {!m.es_dm && <BotonTexto texto="Mandar código" style={{ marginLeft: -12 }} alTocar={() => void hacer("mandar código de D&D", async () => compartirCodigo(
              `Código de ${m.nombre} para jugar en ${mundo.nombre}. En La Piedra Autista tocá D&D y pegalo:`, await rpc<string>("krabor_invitar", { p_miembro: m.id })))} />}
          </Tarjeta>
        ))}
      </>}

      {sumar && (
        <Dialogo titulo="Sumar al mundo" alCerrar={() => setSumar(false)}>
          <Chico>{afuera.length ? "Entra sin código y le llega un aviso." : "Todo el grupo ya participa en este mundo."}</Chico>
          <ScrollView>{afuera.map(i => <Opcion key={i.id} nombre={i.nombre} elegida={false} alTocar={() => sumarA(i)} />)}</ScrollView>
        </Dialogo>
      )}
    </ScrollView>
  );
}

function Jugador({ mundo, miembro: m, libres }: { mundo: MiMundo; miembro: Miembro; libres: Miembro[] }) {
  const p = usePaleta();
  const [emparejar, setEmparejar] = useState(false);
  const [sacar, setSacar] = useState(false);
  const vincular = async (p_miembro: string | null) => { await rpc("piedra_vincular", { p_id: m.integrante, p_miembro, p_mundo: mundo.id }); actualizar(); };
  const posibles = libres.filter(x => x.es_dm === m.es_dm);
  return (
    <Tarjeta>
      <Texto fuerte>{m.persona + (m.soy_yo ? " (vos)" : "")}</Texto>
      <Chico color={m.manual && mundo.conectado ? p.talvez : p.gris}>
        {(m.es_dm ? "DM" : "Juega") + (!m.manual ? ` · en Foundry es ${m.nombre}` : mundo.conectado ? " · falta emparejar con su usuario de Foundry" : "")}
      </Chico>
      {(!m.soy_yo || (m.manual && posibles.length > 0)) && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -12 }}>
          {m.manual && posibles.length > 0 && <BotonTexto texto="Emparejar" alTocar={() => setEmparejar(true)} />}
          {!m.soy_yo && <BotonTexto texto="Sacar del mundo" color={p.mal} alTocar={() => setSacar(true)} />}
        </View>
      )}
      {emparejar && (
        <Dialogo titulo={`¿Quién es ${m.persona}?`} alCerrar={() => setEmparejar(false)}>
          <Chico>Elegí su usuario de Foundry. Conserva sus respuestas y pasa a ver las fichas y la wiki de ese usuario.</Chico>
          <ScrollView>{posibles.map(x => <Opcion key={x.id} nombre={x.nombre} elegida={false} alTocar={() => { setEmparejar(false); void hacer("emparejar con Foundry", () => vincular(x.id)); }} />)}</ScrollView>
        </Dialogo>
      )}
      {sacar && <Confirmar pregunta={`¿Sacar a ${m.persona} de ${mundo.nombre}?`} detalle="Deja de ver este mundo. En el grupo y en los demás mundos sigue igual." si="Sacar" alCerrar={() => setSacar(false)} que={() => vincular(null)} />}
    </Tarjeta>
  );
}
