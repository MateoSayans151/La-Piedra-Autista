import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { BotonBorde, BotonTexto, Chico, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Icono, type NombreIcono } from "../../componentes/iconos";
import { abrirMundo, ir, useEsAdmin } from "../../estado";
import { fechaLinda } from "../../fechas";
import { listas, usePaleta } from "../../tema";
import type { Mundo } from "../../tipos";
import { SinDnd } from "./SinDnd";

/** La entrada a D&D: los mundos de cada persona y lo que sirve para todos. */
export function Mundos() {
  const p = usePaleta();
  const esAdmin = useEsAdmin();
  const carga = useCarga<Mundo[]>("krabor_mundos_lista");
  const todos = carga.valor;
  if (!todos) return <Segun carga={carga} vacio="">{() => null}</Segun>;
  if (!todos.length && !esAdmin) return <SinDnd />;

  const mios = todos.filter(m => m.participo);
  const activos = mios.filter(m => !m.archivado), archivados = mios.filter(m => m.archivado), ajenos = todos.filter(m => !m.participo);
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      {carga.error && <Chico>{`${carga.error} Mostrando lo último guardado.`}</Chico>}
      {activos.map(m => <TarjetaMundo key={m.id} mundo={m} />)}
      {!activos.length && <Texto color={p.gris}>{mios.length ? "Todos tus mundos están archivados." : "Todavía no participás en ningún mundo. Creá uno, o entrá a otro con el código que te dé su DM."}</Texto>}
      <View style={e.botones}>
        {esAdmin && <BotonBorde texto="Crear un mundo" alTocar={() => ir({ tipo: "editarMundo", mundo: null })} />}
        <BotonTexto texto="Entrar con un código" alTocar={() => ir({ tipo: "sumarMundo" })} style={[{ alignSelf: "center" }, !esAdmin && { marginLeft: -12 }]} />
      </View>

      {mios.length > 0 && <>
        <Subtitulo>Para cualquier mundo</Subtitulo>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Atajo icono="oraculo" titulo="Oráculo de reglas" detalle="Preguntas de reglas, sin historia" alTocar={() => ir({ tipo: "oraculoReglas" })} />
          <Atajo icono="libro" titulo="Reglamento" detalle="Conjuros, clases, objetos y más" alTocar={() => ir({ tipo: "reglamento" })} />
        </View>
      </>}

      {archivados.length > 0 && <Plegado titulo={`Archivados (${archivados.length})`}>{archivados.map(m => <TarjetaMundo key={m.id} mundo={m} />)}</Plegado>}
      {ajenos.length > 0 && (
        <Plegado titulo={`Otros mundos del grupo (${ajenos.length})`}>
          <Chico>Los ves porque administrás el grupo. Podés cambiar sus datos o archivarlos, pero no ver lo que tienen adentro.</Chico>
          {ajenos.map(m => (
            <Tarjeta key={m.id} alTocar={() => ir({ tipo: "editarMundo", mundo: m })}>
              <Texto letra="titulo">{m.nombre}</Texto>
              <Chico>{[m.sistema_nombre, m.dirige ? `Dirige ${m.dirige}` : "Sin DM", m.archivado ? "archivado" : ""].filter(Boolean).join(" · ")}</Chico>
            </Tarjeta>
          ))}
        </Plegado>
      )}
    </ScrollView>
  );
}

const DIJE = { si: "Vas", no: "No vas", quizas: "Quizás vas" };

function TarjetaMundo({ mundo: m }: { mundo: Mundo }) {
  const p = usePaleta();
  const proxima = m.archivado ? null : m.proxima;
  return (
    <Tarjeta alTocar={() => abrirMundo(m.id)} style={{ gap: 12, borderWidth: 1, borderColor: p.linea }}>
      <View style={{ flexDirection: "row", gap: 14 }}>
        <View style={[e.emblema, { backgroundColor: p.elegido }]}><Icono nombre="d20" color={p.sobreElegido} tamano={30} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto letra="titulo">{m.nombre}</Texto>
          <Chico>{m.sistema_nombre}</Chico>
          <Chico color={p.acento}>{m.es_dm ? "Dirigís este mundo" : [`Jugás como ${m.soy}`, m.dirige ? `dirige ${m.dirige}` : ""].filter(Boolean).join(" · ")}</Chico>
        </View>
      </View>
      {!!m.descripcion && <Texto color={p.gris} numberOfLines={3}>{m.descripcion}</Texto>}
      <View style={[e.proxima, { borderColor: p.linea }]}>
        <Icono nombre="calendario" color={proxima ? p.texto : p.gris} tamano={18} />
        {proxima ? (
          <View style={{ flex: 1 }}>
            <Texto letra="boton">{fechaLinda(proxima.fecha)}</Texto>
            <Chico color={proxima.mi_respuesta ? p.gris : p.talvez}>{`${proxima.titulo} · ${proxima.mi_respuesta ? DIJE[proxima.mi_respuesta] : "Falta tu respuesta"}`}</Chico>
          </View>
        ) : <Chico>{m.archivado ? "Archivado" : "Sin próxima reunión"}</Chico>}
      </View>
    </Tarjeta>
  );
}

function Atajo({ icono, titulo, detalle, alTocar }: { icono: NombreIcono; titulo: string; detalle: string; alTocar: () => void }) {
  const p = usePaleta();
  return (
    <Tarjeta alTocar={alTocar} style={{ flex: 1 }}>
      <Icono nombre={icono} color={p.acento} />
      <Texto fuerte>{titulo}</Texto>
      <Chico>{detalle}</Chico>
    </Tarjeta>
  );
}

function Plegado({ titulo, children }: { titulo: string; children: ReactNode }) {
  const p = usePaleta();
  const [abierto, setAbierto] = useState(false);
  return <>
    <Pressable onPress={() => setAbierto(!abierto)} accessibilityRole="button" accessibilityState={{ expanded: abierto }} android_ripple={{ color: p.linea }} style={e.plegado}>
      <Texto letra="subtitulo" color={p.acento} style={{ flex: 1 }}>{titulo}</Texto>
      <Texto letra="titulo" color={p.acento}>{abierto ? "−" : "+"}</Texto>
    </Pressable>
    {abierto && children}
  </>;
}

const e = StyleSheet.create({
  emblema: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  proxima: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, paddingTop: 12 },
  botones: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  plegado: { flexDirection: "row", alignItems: "center", minHeight: 48, marginTop: 8 }
});
