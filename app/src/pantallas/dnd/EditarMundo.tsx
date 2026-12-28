import { useState } from "react";
import { View } from "react-native";
import { Boton, BotonBorde, Chico, Opcion, Subtitulo } from "../../componentes/basicos";
import { Confirmar } from "../../componentes/dialogos";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { abrirMundo, actualizar, avisar, guardarYo, hacer, volver } from "../../estado";
import { rpc } from "../../nube";
import type { Mundo, Perfil } from "../../tipos";

/** Crear un mundo (quien administra el grupo) o cambiar sus datos (su DM o quien administra). */
export function EditarMundo({ mundo: m }: { mundo: Mundo | null }) {
  const [nombre, setNombre] = useState(m?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(m?.descripcion ?? "");
  const [otro, setOtro] = useState(m !== null && m.sistema !== "dnd5e");
  const [cual, setCual] = useState(m && m.sistema !== "dnd5e" ? m.sistema_nombre : "");
  const [ocupado, setOcupado] = useState(false);
  const [archivar, setArchivar] = useState(false);

  const listo = !!nombre.trim() && (!otro || !!cual.trim());
  const guardar = () => rpc<string>("krabor_mundo_guardar", { p_id: m?.id ?? null, p_nombre: nombre, p_descripcion: descripcion, p_sistema: otro ? cual : "D&D 5e" });
  const crear = async () => {
    setOcupado(true);
    const bien = await hacer("crear mundo", async () => {
      const id = await guardar();
      await guardarYo(await rpc<Perfil>("piedra_perfil"));
      abrirMundo(id);
      actualizar();
      avisar("Mundo creado. En el engranaje sumás jugadores.");
    });
    if (!bien) setOcupado(false);
  };
  const cambiarArchivo = async (p_archivar: boolean) => {
    if (!m) return;
    await rpc("krabor_mundo_archivar", { p_id: m.id, p_archivar });
    avisar(p_archivar ? "Mundo archivado." : "El mundo volvió a la lista.");
    volver();
    actualizar();
  };

  return (
    <Formulario>
      <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} maxLength={80} />
      <Campo nombre="De qué se trata (opcional)" valor={descripcion} alCambiar={setDescripcion} lineas={3} maxLength={300} />
      <View>
        <Subtitulo>Sistema de juego</Subtitulo>
        {m?.conectado ? <Chico>{`${m.sistema_nombre}. Lo dice Foundry, así que no se cambia desde acá.`}</Chico> : <>
          <Opcion nombre="Dungeons & Dragons 5e" elegida={!otro} alTocar={() => setOtro(false)} />
          <Opcion nombre="Otro" elegida={otro} alTocar={() => setOtro(true)} />
          {otro && <Campo nombre="¿Cuál?" valor={cual} alCambiar={setCual} maxLength={60} style={{ marginTop: 8 }} />}
        </>}
      </View>
      {m ? <Guardar texto="Guardar" listo={listo} que={guardar} /> : <>
        <Chico>Vas a ser su DM. Funciona sin Foundry (jugadores, reuniones y Oráculo) y lo podés conectar cuando quieras.</Chico>
        <Boton ancho texto={ocupado ? "Creando…" : "Crear mundo"} apagado={!listo || ocupado} alTocar={crear} />
      </>}
      {m && (
        <View style={{ gap: 6 }}>
          <Subtitulo>{m.archivado ? "Archivado" : "Archivar"}</Subtitulo>
          <Chico>{m.archivado ? "No se le pueden armar reuniones. Todo lo demás sigue guardado." : "Para una campaña que terminó o quedó en pausa. No se borra nada y se puede volver atrás."}</Chico>
          <BotonBorde texto={m.archivado ? "Desarchivar" : "Archivar mundo"} alTocar={() => m.archivado ? void hacer("desarchivar mundo", () => cambiarArchivo(false)) : setArchivar(true)} />
        </View>
      )}
      {archivar && <Confirmar pregunta={`¿Archivar ${m?.nombre}?`} detalle="Pasa a «Archivados» para todos y no se le pueden armar reuniones. No se borra nada." si="Archivar" alCerrar={() => setArchivar(false)} que={() => cambiarArchivo(true)} />}
    </Formulario>
  );
}
