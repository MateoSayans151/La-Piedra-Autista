import { useState, type ReactNode } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Chico, Subtitulo, Tarjeta, Texto, Vacio } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { TextoRico } from "../../componentes/TextoRico";
import { ir, useDonde, useEsDm, useMundo } from "../../estado";
import { fechaLinda } from "../../fechas";
import { listas, usePaleta } from "../../tema";
import type { CosaFicha, DatosFicha, Ficha } from "../../tipos";

const signo = (n: number) => n >= 0 ? `+${n}` : `${n}`;
const oRaya = (n: number | null, conSigno = false) => n === null ? "–" : conSigno ? signo(n) : `${n}`;
const juntar = (...partes: string[]) => partes.filter(Boolean).join(" · ");

/** Para las pantallas que se llenan desde Foundry, cuando el mundo todavía no está conectado. */
export const SIN_FOUNDRY = (esDm: boolean, que: string) => esDm
  ? `Este mundo no está conectado con Foundry, así que ${que} no aparecen acá.\n\nPara conectarlo, tocá el engranaje y después «Conectar con Foundry».`
  : `Acá van a aparecer ${que} cuando el DM conecte este mundo con Foundry.`;

/** El DM ve todas las fichas; un jugador ve directamente la suya. */
export function Fichas() {
  const p = usePaleta();
  const esDm = useEsDm();
  const conectado = useMundo()?.conectado === true;
  const carga = useCarga<Ficha[]>("krabor_fichas_lista", useDonde());
  return (
    <Segun carga={carga} vacio={!conectado ? SIN_FOUNDRY(esDm, "los personajes") : esDm ? "Todavía no hay personajes de jugadores en Foundry." : "Todavía no tenés un personaje. Crealo en Foundry y aparece acá."}>
      {fichas => !esDm && fichas.length === 1 ? <Detalle ficha={fichas[0]} /> : (
        <FlatList contentContainerStyle={listas.contenido} data={fichas} keyExtractor={f => f.id} renderItem={({ item: f }) => (
          <Tarjeta alTocar={() => ir({ tipo: "ficha", id: f.id })}>
            <Texto letra="titulo">{f.nombre}</Texto>
            {f.datos.basica ? <Chico>{f.datos.sistema}</Chico> : <>
              <Chico>{juntar(f.datos.especie, f.datos.clase) || "Sin clase todavía"}</Chico>
              <Vida datos={f.datos} />
            </>}
            {esDm && <Chico color={p.talvez}>{f.jugadores?.length ? `Juega: ${f.jugadores.join(", ")}` : "Sin jugador asignado"}</Chico>}
          </Tarjeta>
        )} />
      )}
    </Segun>
  );
}

export function VerFicha({ id }: { id: string }) {
  const carga = useCarga<Ficha[]>("krabor_fichas_lista", useDonde());
  return (
    <Segun carga={carga} vacio="Esa ficha ya no existe.">
      {fichas => { const f = fichas.find(x => x.id === id); return f ? <Detalle ficha={f} /> : <Vacio texto="Esa ficha ya no existe." />; }}
    </Segun>
  );
}

function Vida({ datos: d }: { datos: DatosFicha }) {
  const p = usePaleta();
  const parte = d.pg_max > 0 ? Math.min(1, Math.max(0, d.pg / d.pg_max)) : 0;
  const color = parte > 0.5 ? p.bien : parte > 0.25 ? p.acento : p.mal;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={[e.barra, { backgroundColor: p.panelAlto }]}><View style={{ width: `${parte * 100}%`, height: 8, backgroundColor: color }} /></View>
      <Texto letra="chico">{`${d.pg}/${d.pg_max} PG${d.pg_temp > 0 ? ` (+${d.pg_temp})` : ""}`}</Texto>
    </View>
  );
}

const MONEDAS: [string, string][] = [["pp", "platino"], ["gp", "oro"], ["ep", "electro"], ["sp", "plata"], ["cp", "cobre"]];

function Detalle({ ficha: f }: { ficha: Ficha }) {
  const p = usePaleta();
  const d = f.datos;
  if (d.basica) return <Basica ficha={f} />;
  const monedas = MONEDAS.filter(([k]) => d.monedas?.[k]).map(([k, n]) => `${d.monedas?.[k]} ${n}`).join(" · ");
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <View>
        <Texto letra="enorme">{f.nombre}</Texto>
        <Texto color={p.gris}>{juntar(d.especie, d.clase, d.trasfondo) || "Personaje sin terminar"}</Texto>
      </View>
      <Tarjeta><Vida datos={d} />{!!d.estados?.length && <Texto color={p.mal}>{d.estados.join(", ")}</Texto>}</Tarjeta>
      <View style={e.fila}>
        <Cuadro><Texto letra="titulo">{oRaya(d.ca)}</Texto><Chico>Armadura</Chico></Cuadro>
        <Cuadro><Texto letra="titulo">{oRaya(d.iniciativa, true)}</Texto><Chico>Iniciativa</Chico></Cuadro>
        <Cuadro><Texto letra="titulo">{oRaya(d.competencia, true)}</Texto><Chico>Compet.</Chico></Cuadro>
        <Cuadro><Texto letra="titulo">{oRaya(d.percepcion)}</Texto><Chico>Percep.</Chico></Cuadro>
      </View>
      {!!d.velocidad && <Chico>{`Velocidad: ${d.velocidad}`}</Chico>}

      <Subtitulo>Características</Subtitulo>
      <View style={[e.fila, { flexWrap: "wrap" }]}>
        {d.caracteristicas?.map(c => (
          <Cuadro key={c.nombre} style={{ flexBasis: "30%" }}>
            <Chico>{c.nombre}</Chico>
            <Texto letra="grande" color={p.acento}>{signo(c.mod)}</Texto>
            <Chico>{`${c.valor} · salv. ${signo(c.salvacion)}`}</Chico>
          </Cuadro>
        ))}
      </View>
      {!!d.habilidades?.length && (
        <Desplegable titulo="Habilidades">
          {d.habilidades.map(h => (
            <View key={h.nombre} style={{ flexDirection: "row", paddingVertical: 3 }}><Texto style={{ flex: 1 }} color={h.competente ? p.acento : p.texto}>{h.nombre}</Texto><Texto>{signo(h.total)}</Texto></View>
          ))}
          <Chico>En ámbar, las que tienen competencia.</Chico>
        </Desplegable>
      )}
      {!!d.espacios?.length && <>
        <Subtitulo>Espacios de conjuro</Subtitulo>
        <View style={[e.fila, { flexWrap: "wrap" }]}>
          {d.espacios.map(x => <Texto key={x.nombre} style={[e.espacio, { backgroundColor: p.panel }]}>{`${x.nombre}: ${x.valor}/${x.max}`}</Texto>)}
        </View>
      </>}
      <Cosas titulo="Conjuros" cosas={d.conjuros} />
      <Cosas titulo="Objetos" cosas={d.objetos} />
      {!!monedas && <Texto color={p.acento}>{monedas}</Texto>}
      <Cosas titulo="Rasgos y dotes" cosas={d.rasgos} />
      {!!d.historia && <View><Subtitulo>Historia</Subtitulo><TextoRico texto={d.historia} /></View>}
      <Chico>{`Subida desde Foundry: ${fechaLinda(f.actualizado)}`}</Chico>
    </ScrollView>
  );
}

/** La ficha de un sistema del que el módulo de Foundry solo sabe leer el nombre y las notas. */
function Basica({ ficha: { nombre, datos, actualizado } }: { ficha: Ficha }) {
  return (
    <ScrollView contentContainerStyle={listas.contenido}>
      <View><Texto letra="enorme">{nombre}</Texto><Texto color={usePaleta().gris}>{datos.sistema}</Texto></View>
      <View><Subtitulo>Notas</Subtitulo>{datos.historia ? <TextoRico texto={datos.historia} /> : <Chico>Este personaje no tiene notas en Foundry.</Chico>}</View>
      <Chico>Las características y los objetos de este sistema se ven en Foundry: la app todavía no sabe leerlos.</Chico>
      <Chico>{`Subida desde Foundry: ${fechaLinda(actualizado)}`}</Chico>
    </ScrollView>
  );
}

function Cuadro({ children, style }: { children: ReactNode; style?: { flexBasis: "30%" } }) {
  return <View style={[e.cuadro, { backgroundColor: usePaleta().panel }, style]}>{children}</View>;
}

function Cosas({ titulo, cosas }: { titulo: string; cosas?: CosaFicha[] }) {
  if (!cosas?.length) return null;
  const extra = (x: CosaFicha) => juntar(
    x.tipo !== "spell" ? "" : x.nivel ? `nivel ${x.nivel}` : "truco", x.preparado ? "preparado" : "",
    x.cantidad !== 1 ? `x${x.cantidad}` : "", x.equipado ? "equipado" : "", x.usos ? `usos ${x.usos}` : "");
  return <>
    <Subtitulo>{titulo}</Subtitulo>
    {cosas.map((x, i) => <Desplegable key={i} titulo={x.nombre} extra={extra(x)}>{x.texto ? <TextoRico texto={x.texto} /> : <Chico>Sin descripción.</Chico>}</Desplegable>)}
  </>;
}

/** Renglón que muestra más al tocarlo. */
function Desplegable({ titulo, extra, children }: { titulo: string; extra?: string; children: ReactNode }) {
  const p = usePaleta();
  const [abierto, setAbierto] = useState(false);
  return (
    <View style={{ backgroundColor: p.panel, borderRadius: 12, overflow: "hidden" }}>
      <Pressable onPress={() => setAbierto(!abierto)} accessibilityRole="button" accessibilityState={{ expanded: abierto }} android_ripple={{ color: p.linea }} style={e.desplegable}>
        <View style={{ flex: 1 }}><Texto>{titulo}</Texto>{!!extra && <Chico>{extra}</Chico>}</View>
        <Texto letra="titulo" color={p.acento}>{abierto ? "−" : "+"}</Texto>
      </Pressable>
      {abierto && <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>{children}</View>}
    </View>
  );
}

const e = StyleSheet.create({
  barra: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  fila: { flexDirection: "row", gap: 8 },
  cuadro: { flex: 1, borderRadius: 12, paddingHorizontal: 6, paddingVertical: 10, alignItems: "center" },
  espacio: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  desplegable: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12 }
});
