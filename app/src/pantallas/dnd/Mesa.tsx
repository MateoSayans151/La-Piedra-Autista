import { useState } from "react";
import { ScrollView, View } from "react-native";
import { BotonBorde, BotonTexto, Chico, Opcion, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { Confirmar, Dialogo } from "../../componentes/dialogos";
import { Campo } from "../../componentes/formulario";
import { actualizar, avisar, hacer, ir, useMundo } from "../../estado";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { MiMundo, Miembro, Mundo } from "../../tipos";
import { compartirAcceso } from "./compartir";

export const nombreDe = (m: Miembro) => m.apodo ?? m.nombre;
/** Usuarios de Foundry que todavía no son de nadie. A los sumados a mano se los ve siempre, aunque no hayan entrado. */
const libre = (m: Miembro) => !m.manual && !m.celulares && !m.soy_yo;

/** Solo para el DM: los datos del mundo, quiénes juegan y la conexión con Foundry. */
export function Mesa() {
  const mundo = useMundo();
  return mundo && <LaMesa mundo={mundo} />;
}

function LaMesa({ mundo }: { mundo: MiMundo }) {
  const datos = (useCarga<Mundo[]>("krabor_mundos_lista").valor ?? []).find(m => m.id === mundo.id);
  const miembros = useCarga<Miembro[]>("krabor_miembros_lista", { p_mundo: mundo.id }, false).valor ?? [];   // trae códigos: no queda en el celular
  const [sumar, setSumar] = useState(false);
  const libres = miembros.filter(libre);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={listas.contenido}>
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
      <Chico>Cada uno entra con un código que le mandás en privado. Si alguien cambia de celular, mandale otro: solo abre este mundo.</Chico>
      {miembros.filter(m => !libre(m)).map(m => <Jugador key={m.id} mundo={mundo} miembro={m} libres={libres} />)}
      <BotonBorde texto="Sumar a alguien" alTocar={() => setSumar(true)} />

      {libres.length > 0 && <>
        <Subtitulo>Usuarios de Foundry que no entraron</Subtitulo>
        <Chico>Mandales su código: quien lo use entra a este mundo como ese usuario, con sus fichas y su wiki.</Chico>
        {libres.map(m => (
          <Tarjeta key={m.id}>
            <Texto fuerte>{m.nombre + (m.es_dm ? " (DM)" : "")}</Texto>
            <BotonTexto texto={m.codigo ? "Mandar un código nuevo" : "Mandar código"} style={{ marginLeft: -12 }} alTocar={() => mandarCodigo(m, mundo)} />
          </Tarjeta>
        ))}
      </>}
      {sumar && <Sumar mundo={mundo} alCerrar={() => setSumar(false)} />}
    </ScrollView>
  );
}

const mandarCodigo = (m: Miembro, mundo: MiMundo) => void hacer("mandar código", async () => {
  const codigo = await rpc<string>("krabor_invitar", { p_miembro: m.id });
  actualizar();
  await compartirAcceso(codigo, nombreDe(m), mundo.nombre);
});

/** Suma a alguien por su nombre y ya le manda el código. */
export function Sumar({ mundo, alCerrar }: { mundo: MiMundo; alCerrar: () => void }) {
  const [nombre, setNombre] = useState("");
  const [dirige, setDirige] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const sumar = async () => {
    setOcupado(true);
    const listo = await hacer("sumar jugador", async () => {
      const { codigo } = await rpc<{ codigo: string }>("dragones_jugador_sumar", { p_mundo: mundo.id, p_nombre: nombre, p_dirige: dirige });
      alCerrar();
      actualizar();
      await compartirAcceso(codigo, nombre.trim(), mundo.nombre);
    });
    if (!listo) setOcupado(false);
  };
  return (
    <Dialogo titulo="Sumar a alguien" alCerrar={alCerrar} si={{ texto: "Sumar y mandar código", apagado: !nombre.trim() || ocupado, alTocar: () => void sumar() }}>
      <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} autoCapitalize="words" maxLength={60} autoFocus />
      <View>
        <Opcion nombre="Juega" elegida={!dirige} alTocar={() => setDirige(false)} />
        <Opcion nombre="También dirige" detalle="Ve y cambia todo, y puede crear mundos" elegida={dirige} alTocar={() => setDirige(true)} />
      </View>
    </Dialogo>
  );
}

function Jugador({ mundo, miembro: m, libres }: { mundo: MiMundo; miembro: Miembro; libres: Miembro[] }) {
  const p = usePaleta();
  const [abierto, setAbierto] = useState<"emparejar" | "sacar" | "codigo" | null>(null);
  const cerrar = () => setAbierto(null);
  const posibles = libres.filter(x => x.es_dm === m.es_dm);
  const sinEntrar = !m.celulares;
  const detalle = [m.es_dm ? "DM" : "Juega", !m.manual && m.nombre !== nombreDe(m) && `en Foundry es ${m.nombre}`, m.manual && mundo.conectado && "falta emparejar con su usuario de Foundry",
    sinEntrar ? "todavía no entró" : !m.dragones && "no entró a Dragones, usa la app anterior"].filter(Boolean).join(" · ");
  return (
    <Tarjeta>
      <Texto fuerte>{nombreDe(m) + (m.soy_yo ? " (vos)" : "")}</Texto>
      <Chico color={sinEntrar || (m.manual && mundo.conectado) ? p.talvez : p.gris}>{detalle}</Chico>
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -12 }}>
        <BotonTexto texto={m.soy_yo ? "Código para otro celular" : "Mandar código"} alTocar={() => m.dragones && !m.soy_yo ? setAbierto("codigo") : mandarCodigo(m, mundo)} />
        {m.manual && posibles.length > 0 && <BotonTexto texto="Emparejar" alTocar={() => setAbierto("emparejar")} />}
        {!m.soy_yo && <BotonTexto texto="Sacar" color={p.mal} alTocar={() => setAbierto("sacar")} />}
      </View>
      {abierto === "codigo" && (
        <Dialogo titulo={`Código para ${nombreDe(m)}`} alCerrar={cerrar} si={{ texto: "Mandar código", alTocar: () => { cerrar(); mandarCodigo(m, mundo); } }}>
          <Texto color={p.gris}>Ya entró. El código es para sumar otro celular: mandáselo en privado, porque quien lo use ve este mundo como esa persona.</Texto>
        </Dialogo>
      )}
      {abierto === "emparejar" && (
        <Dialogo titulo={`¿Quién es ${nombreDe(m)}?`} alCerrar={cerrar}>
          <Chico>Elegí su usuario de Foundry. Conserva sus respuestas y pasa a ver las fichas y la wiki de ese usuario.</Chico>
          <ScrollView>{posibles.map(x => <Opcion key={x.id} nombre={x.nombre} elegida={false} alTocar={() => { cerrar(); void hacer("emparejar con Foundry", async () => { await rpc("dragones_emparejar", { p_manual: m.id, p_foundry: x.id }); actualizar(); avisar("Listo, emparejados."); }); }} />)}</ScrollView>
        </Dialogo>
      )}
      {abierto === "sacar" && <Confirmar pregunta={`¿Sacar a ${nombreDe(m)} de ${mundo.nombre}?`} detalle="Deja de ver este mundo en todos sus dispositivos. En los demás mundos sigue igual." si="Sacar" alCerrar={cerrar}
        que={async () => { await rpc("dragones_jugador_sacar", { p_miembro: m.id }); actualizar(); }} />}
    </Tarjeta>
  );
}
