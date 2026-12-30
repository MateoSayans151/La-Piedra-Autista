import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Asistencia, Respuestas } from "../../componentes/asistencia";
import { BotonIcono, BotonTexto, Chico, Subtitulo, Tarjeta, Texto, Vacio } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { FotosJuntada } from "../../componentes/FotosJuntada";
import { FilaJuego } from "../../componentes/FilaJuego";
import { DatosPartido } from "../../componentes/Partido";
import { VerJuego } from "../../componentes/VerJuego";
import { Icono } from "../../componentes/iconos";
import { actualizar, avisar, hacer, ir } from "../../estado";
import { abrirMapa } from "../../externo";
import { fechaLinda } from "../../fechas";
import { momentoDe, useAhora } from "../../momento";
import { rpc } from "../../nube";
import { listas, usePaleta } from "../../tema";
import type { Cosa, Juego, Juntada, TipoCosa } from "../../tipos";
import { AgregarCosa } from "./AgregarCosa";
import { ElegirJuego } from "./ElegirJuego";

export function VerJuntada({ id }: { id: string }) {
  const carga = useCarga<Juntada[]>("piedra_juntadas_todas");
  return (
    <Segun carga={carga} vacio="Esa juntada ya no existe.">
      {todas => { const j = todas.find(x => x.id === id); return j ? <Detalle juntada={j} /> : <Vacio texto="Esa juntada ya no existe." />; }}
    </Segun>
  );
}

const TIPOS: [TipoCosa, string][] = [["juego", "Para jugar"], ["bebida", "Para tomar"], ["comida", "Para comer"], ["otro", "Otras cosas"]];

/** En fútbol los juegos de mesa no van, salvo que alguien haya anotado uno: ahí aparecen al final. */
const tiposDe = (j: Juntada) => j.tipo !== "futbol" ? TIPOS : [...TIPOS.slice(1), ...TIPOS.slice(0, 1).filter(() => j.cosas.some(c => c.tipo === "juego"))];

function Detalle({ juntada: j }: { juntada: Juntada }) {
  const p = usePaleta();
  const cuando = momentoDe(j, useAhora());
  const [viendo, setViendo] = useState<Juego | null>(null);
  const juegos = useCarga<Juego[]>("piedra_juegos_todos").valor ?? [];
  const [cancelar, setCancelar] = useState(false);
  const [agregando, setAgregando] = useState<TipoCosa | null>(null);
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <View style={{ gap: 4 }}>
        <Texto letra="enorme">{j.titulo}</Texto>
        <Texto fuerte color={p.acento}>{fechaLinda(j.fecha)}</Texto>
        {j.cancelada ? <Texto color={p.mal}>Cancelada</Texto> : cuando !== "falta" && <Texto fuerte color={cuando === "en curso" ? p.bien : p.gris}>{cuando === "en curso" ? "En curso" : "Ya fue"}</Texto>}
        {!!j.organiza && <Chico>{`Organiza ${j.organiza}`}</Chico>}
        {!!j.notas && <Texto style={{ marginTop: 6 }}>{j.notas}</Texto>}
      </View>
      {cuando !== "falta" && <FotosJuntada juntada={j.id} cancelada={j.cancelada} />}
      {!!j.lugar && <Lugar nombre={j.lugar} direccion={j.direccion} mapa={j.partido?.mapa} />}
      {!j.lugar && !!j.partido?.mapa && <Lugar nombre="Cancha" direccion="" mapa={j.partido.mapa} />}
      {j.partido && <DatosPartido juntada={j} partido={j.partido} />}
      <Tarjeta>
        {!j.cancelada && <Asistencia mia={j.mi_respuesta} responder={async r => { await rpc("piedra_asistir", { p_juntada: j.id, p_respuesta: r }); actualizar(); }} />}
        <Respuestas gente={j.respuestas} />
      </Tarjeta>
      {tiposDe(j).map(([tipo, nombre]) => {
        const cosas = j.cosas.filter(c => c.tipo === tipo);
        return (
          <View key={tipo} style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Subtitulo>{nombre}</Subtitulo>
              {!j.cancelada && <BotonTexto texto="Agregar" alTocar={() => setAgregando(tipo)} />}
            </View>
            {cosas.length === 0 && <Chico>Nada anotado todavía.</Chico>}
            {cosas.map(c => {
              const g = juegos.find(x => x.id === c.juego);
              return (
                <View key={c.id} style={{ gap: 2 }}>
                  {g && <FilaJuego juego={g} alTocar={() => setViendo(g)}>{!!g.descripcion && <Chico>{g.descripcion.length > 110 ? `${g.descripcion.slice(0, 110).trim()}…` : g.descripcion}</Chico>}</FilaJuego>}
                  <FilaCosa cosa={c} cancelada={j.cancelada} conFoto={!!g} />
                </View>
              );
            })}
          </View>
        );
      })}
      {j.editable && !j.cancelada && (
        <View style={{ flexDirection: "row", marginTop: 12 }}>
          <BotonTexto texto="Editar" alTocar={() => ir({ tipo: "editarJuntada", juntada: j })} />
          <BotonTexto texto="Cancelar juntada" color={p.mal} alTocar={() => setCancelar(true)} />
        </View>
      )}
      {cancelar && <Confirmar pregunta="¿Cancelar la juntada?" detalle="A todos les llega el aviso de que se canceló." si="Sí, cancelarla" alCerrar={() => setCancelar(false)}
        que={async () => { await rpc("piedra_juntada_cancelar", { p_id: j.id }); actualizar(); avisar("Juntada cancelada. A los demás les llega el aviso."); }} />}
      {viendo && <VerJuego juego={viendo} alCerrar={() => setViendo(null)} />}
      {agregando === "juego" && <ElegirJuego juntada={j} alCerrar={() => setAgregando(null)} />}
      {agregando && agregando !== "juego" && <AgregarCosa juntada={j.id} tipo={agregando} alCerrar={() => setAgregando(null)} />}
    </ScrollView>
  );
}

function Lugar({ nombre, direccion, mapa = "" }: { nombre: string; direccion: string; mapa?: string }) {
  const p = usePaleta();
  return (
    <Pressable onPress={() => abrirMapa(mapa || direccion || nombre)} accessibilityRole="button" android_ripple={{ color: p.linea }} style={[e.fila, { backgroundColor: p.panel, padding: 14, gap: 12 }]}>
      <Icono nombre="lugar" color={p.acento} />
      <View style={{ flex: 1 }}><Texto fuerte>{nombre}</Texto>{!!(direccion || mapa) && <Chico>{direccion || (mapa.startsWith("https://") ? "Ubicación en Google Maps" : mapa)}</Chico>}</View>
      <Texto letra="boton" color={p.acento}>Cómo llegar</Texto>
    </Pressable>
  );
}

/** `conFoto`: arriba ya se ve el juego, así que no repite el nombre. */
function FilaCosa({ cosa: c, cancelada, conFoto = false }: { cosa: Cosa; cancelada: boolean; conFoto?: boolean }) {
  const p = usePaleta();
  const falta = !c.lo_llevo && !c.lleva;
  const guardar = (que: () => Promise<unknown>) => hacer("cosas de la juntada", async () => { await que(); actualizar(); });
  return (
    <View style={[e.fila, { backgroundColor: p.panel, paddingLeft: 16, paddingRight: 4, paddingVertical: 6, minHeight: 60 }]}>
      <View style={{ flex: 1 }}>
        {!conFoto && <Texto>{c.texto}</Texto>}
        <Chico color={c.lo_llevo ? p.bien : falta ? p.mal : p.gris}>{c.lo_llevo ? "Lo llevás vos" : falta ? "Falta quien lo lleve" : `Lo lleva ${c.lleva}`}</Chico>
      </View>
      {!cancelada && (c.lo_llevo || falta) && <BotonTexto texto={c.lo_llevo ? "No lo llevo" : "Lo llevo yo"} alTocar={() => guardar(() => rpc("piedra_cosa_llevar", { p_id: c.id, p_lo_llevo: !c.lo_llevo }))} />}
      {!cancelada && c.borrable && <BotonIcono icono="cerrar" nombre={`Sacar ${c.texto}`} color={p.gris} alTocar={() => guardar(() => rpc("piedra_cosa_borrar", { p_id: c.id }))} />}
    </View>
  );
}

const e = StyleSheet.create({ fila: { flexDirection: "row", alignItems: "center", borderRadius: 12, overflow: "hidden" } });
