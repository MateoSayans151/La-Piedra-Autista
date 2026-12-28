import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FlatList, ScrollView, SectionList, TextInput, View } from "react-native";
import { BotonIcono, Filtro, Subtitulo, Vacio } from "../../componentes/basicos";
import { Esperando, Segun, useCarga } from "../../componentes/carga";
import { Fila, FilaEntrada } from "../../componentes/filas";
import { Icono } from "../../componentes/iconos";
import { cambiar, dondeEs, ir, useDonde, useEsDm, useEstado, useMundo } from "../../estado";
import { anotarError } from "../../errores";
import { rpc } from "../../nube";
import { letras, listas, usePaleta } from "../../tema";
import type { EntradaWiki, SeccionWiki } from "../../tipos";
import { SIN_FOUNDRY } from "./Fichas";

const SECCIONES: [SeccionWiki, string][] = [["partidas", "Partidas"], ["mundo", "Mundo"], ["diarios", "Diarios"], ["reglas", "Reglas"]];

export function Wiki() {
  const seccion = useEstado(e => e.seccionWiki);
  return (
    <Buscador pista="Buscar en la wiki y las reglas">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 4 }}>
        {SECCIONES.map(([k, n]) => <Filtro key={k} texto={n} elegido={seccion === k} alTocar={() => cambiar({ seccionWiki: k })} />)}
      </ScrollView>
      <Seccion key={seccion} seccion={seccion} />
    </Buscador>
  );
}

/** El reglamento, sin entrar a ningún mundo. */
export const Reglamento = () => <Buscador pista="Buscar en el reglamento"><Seccion seccion="reglas" /></Buscador>;

/** Un campo para buscar. Mientras no se busca nada, muestra lo de adentro. */
function Buscador({ pista, children }: { pista: string; children: ReactNode }) {
  const p = usePaleta();
  const [consulta, setConsulta] = useState("");
  const buscada = consulta.trim();
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginVertical: 6, paddingLeft: 14, borderWidth: 1, borderColor: p.gris, borderRadius: 14, minHeight: 52 }}>
        <Icono nombre="buscar" color={p.gris} />
        <TextInput value={consulta} onChangeText={setConsulta} placeholder={pista} placeholderTextColor={p.gris} returnKeyType="search"
          selectionColor={p.acento} cursorColor={p.acento} style={[letras.normal, { flex: 1, color: p.texto, paddingHorizontal: 10 }]} />
        {!!consulta && <BotonIcono icono="cerrar" nombre="Borrar" color={p.gris} alTocar={() => setConsulta("")} />}
      </View>
      {buscada.length >= 2 ? <Resultados consulta={buscada} /> : children}
    </View>
  );
}

function agrupar(entradas: EntradaWiki[]) {
  const grupos = new Map<string, EntradaWiki[]>();
  for (const e of entradas) grupos.set(e.grupo, [...grupos.get(e.grupo) ?? [], e]);
  return [...grupos].map(([title, data]) => ({ title, data }));
}

function Seccion({ seccion }: { seccion: SeccionWiki }) {
  const mundo = useMundo(), esDm = useEsDm();
  const carga = useCarga<EntradaWiki[]>("krabor_wiki_lista", { p_seccion: seccion, ...useDonde() });
  const grupos = useMemo(() => agrupar(carga.valor ?? []), [carga.valor]);
  return (
    <Segun carga={carga} vacio={seccion === "reglas" ? "Todavía no hay un reglamento cargado para este sistema."
      : mundo && !mundo.conectado ? SIN_FOUNDRY(esDm, "la historia y los diarios") : "Todavía no hay nada para mostrar acá."}>
      {() => seccion === "reglas" || seccion === "diarios"
        ? <FlatList contentContainerStyle={[listas.contenido, { gap: 6 }]} data={grupos} keyExtractor={g => g.title} renderItem={({ item: { title, data } }) => data.length === 1
            ? <Fila titulo={title} secreto={data[0].secreto} alTocar={() => ir({ tipo: "entrada", id: data[0].id, titulo: title })} />
            : <Fila titulo={title} detalle={`${data.length} páginas`} secreto={data.every(e => e.secreto)} alTocar={() => ir({ tipo: "grupo", seccion, grupo: title })} />} />
        : <SectionList contentContainerStyle={[listas.contenido, { gap: 6 }]} sections={grupos} keyExtractor={e => e.id} stickySectionHeadersEnabled={false}
            renderSectionHeader={({ section }) => <Subtitulo>{section.title}</Subtitulo>} renderItem={({ item }) => <FilaEntrada entrada={item} />} />}
    </Segun>
  );
}

function Resultados({ consulta }: { consulta: string }) {
  const mundo = useEstado(e => e.mundo);
  const [lista, setLista] = useState<EntradaWiki[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let sigue = true;
    const reloj = setTimeout(async () => {   // espera a que se termine de escribir
      try { const l = await rpc<EntradaWiki[]>("krabor_wiki_buscar", { p_consulta: consulta, ...dondeEs(mundo) }); if (sigue) { setLista(l); setError(null); } }
      catch (e) { anotarError("buscar en la wiki", e); if (sigue) setError(e instanceof Error ? e.message : "Algo salió mal."); }
    }, 350);
    return () => { sigue = false; clearTimeout(reloj); };
  }, [consulta, mundo]);
  if (error) return <Vacio texto={error} />;
  if (!lista) return <Esperando />;
  if (!lista.length) return <Vacio texto={`No encontré nada con «${consulta}».`} />;
  return (
    <FlatList keyboardShouldPersistTaps="handled" contentContainerStyle={[listas.contenido, { gap: 6 }]} data={lista} keyExtractor={e => e.id}
      renderItem={({ item: e }) => <FilaEntrada entrada={e} detalle={`${e.grupo} · ${(e.extracto ?? "").replaceAll("\n", " ").replaceAll("## ", "")}`} />} />
  );
}
