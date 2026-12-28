import { ScrollView, View } from "react-native";
import { BotonBorde, Chico, Inicial, Opcion, Subtitulo, Texto, Vacio } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Borrar } from "../../componentes/formulario";
import { actualizar, hacer, ir, useEsAdmin, useEstado } from "../../estado";
import { compartirCodigo } from "../../externo";
import { rpc } from "../../nube";
import { listas } from "../../tema";
import type { Integrante, MiMundo, Miembro } from "../../tipos";

export function VerIntegrante({ id }: { id: string }) {
  const carga = useCarga<Integrante[]>("piedra_grupo_lista");
  return (
    <Segun carga={carga} vacio="Esa persona ya no está en el grupo.">
      {gente => { const i = gente.find(x => x.id === id); return i ? <Detalle integrante={i} /> : <Vacio texto="Esa persona ya no está en el grupo." />; }}
    </Segun>
  );
}

function Detalle({ integrante: i }: { integrante: Integrante }) {
  const esAdmin = useEsAdmin();
  const dirijo = useEstado(e => e.yo?.mundos)?.filter(m => m.es_dm && !m.archivado) ?? [];
  const mandarCodigo = () => hacer("mandar código", async () => compartirCodigo(
    `Código de ${i.nombre} para entrar a La Piedra Autista desde otro celular (tocá «Ya estaba y cambié de celular»):`,
    await rpc<string>("piedra_integrante_invitar", { p_id: i.id })));
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}><Inicial nombre={i.nombre} /><Texto letra="enorme" style={{ flex: 1 }}>{i.nombre}</Texto></View>
      {!!i.sobre && <Texto>{i.sobre}</Texto>}
      <View style={{ gap: 4 }}>
        <Subtitulo>Sus juegos</Subtitulo>
        {i.juegos.length === 0 ? <Chico>No cargó ninguno todavía.</Chico> : i.juegos.map((j, n) => <Texto key={n}>{j}</Texto>)}
      </View>
      {(i.yo || esAdmin) && <BotonBorde texto="Editar datos" alTocar={() => ir({ tipo: "editarIntegrante", integrante: i })} />}
      {esAdmin && (
        <View style={{ gap: 6 }}>
          <Subtitulo>Cambio de celular</Subtitulo>
          <Chico>{`Si cambia de celular o borra la app, mandale un código en privado para que vuelva a entrar como ${i.nombre}. Sirve una sola vez.`}</Chico>
          <BotonBorde texto="Mandar código" alTocar={mandarCodigo} />
        </View>
      )}
      {!i.yo && dirijo.length > 0 && <Subtitulo>Dungeons & Dragons</Subtitulo>}
      {!i.yo && dirijo.map(m => <AccesoDnd key={m.id} integrante={i} mundo={m} />)}
      {esAdmin && !i.yo && <Borrar texto="Sacar del grupo" pregunta={`¿Sacar a ${i.nombre} del grupo?`} detalle="Deja de entrar a la app y se borran los juegos que cargó. Para que no vuelva a entrar con el enlace de invitación, renovalo en Grupo."
        que={() => rpc("piedra_integrante_quitar", { p_id: i.id })} />}
    </ScrollView>
  );
}

/** El DM de un mundo elige si esta persona participa y qué usuario de Foundry es. */
function AccesoDnd({ integrante: i, mundo }: { integrante: Integrante; mundo: MiMundo }) {
  const { valor } = useCarga<Miembro[]>("krabor_miembros_lista", { p_mundo: mundo.id });
  if (!valor) return null;
  const suyo = valor.find(m => m.integrante === i.id);
  const usuarios = valor.filter(m => !m.manual && !m.es_dm);
  const hacerlo = (que: () => Promise<unknown>) => hacer("acceso a D&D", async () => { await que(); actualizar(); });
  const elegir = (p_miembro: string | null) => hacerlo(() => rpc("piedra_vincular", { p_id: i.id, p_miembro, p_mundo: mundo.id }));
  const sumar = () => hacerlo(() => rpc("krabor_jugador_sumar", { p_mundo: mundo.id, p_integrante: i.id }));
  return (
    <View>
      <Texto fuerte>{mundo.nombre}</Texto>
      {suyo?.es_dm ? <Chico>También dirige este mundo.</Chico> : <>
        <Chico>{usuarios.length ? "Elegí qué usuario de Foundry es: va a ver sus fichas y su wiki." : "Elegí si participa."}</Chico>
        <Opcion nombre="No participa" elegida={!suyo} alTocar={() => elegir(null)} />
        {(!suyo || suyo.manual) && <Opcion nombre={usuarios.length ? "Participa, sin usuario de Foundry" : "Participa"} elegida={!!suyo} alTocar={sumar} />}
        {usuarios.map(m => <Opcion key={m.id} nombre={m.nombre} detalle={m.persona && m !== suyo ? `Ahora es ${m.persona}` : undefined} elegida={m === suyo} alTocar={() => elegir(m.id)} />)}
      </>}
    </View>
  );
}
