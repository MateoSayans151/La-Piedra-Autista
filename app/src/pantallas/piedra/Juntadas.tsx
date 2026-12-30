import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { BotonFlotante, BotonTexto, Subtitulo, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Icono } from "../../componentes/iconos";
import { cuantosVan, lugares } from "../../componentes/Partido";
import { PermisoAvisos } from "../../componentes/PermisoAvisos";
import { SubirFotos } from "../../componentes/FotosJuntada";
import { Tablon } from "./Tablon";
import { ir } from "../../estado";
import { fechaLinda, momento } from "../../fechas";
import { estaEnCurso, momentoDe, useAhora } from "../../momento";
import { listas, usePaleta } from "../../tema";
import type { Juntada } from "../../tipos";

export function Juntadas() {
  const p = usePaleta();
  const ahora = useAhora();
  const carga = useCarga<Juntada[]>("piedra_juntadas_todas");
  return (
    <View style={{ flex: 1 }}>
      {!carga.valor?.length && <View style={{ padding: 16, gap: 10 }}><PermisoAvisos /><Tablon /></View>}
      <Segun carga={carga} vacio="No hay ninguna juntada en vista. Tocá «Armar juntada» y al grupo le llega el aviso.">
        {todas => {
          const [enCurso, proximas, pasadas] = ordenar(todas, ahora);
          return (
            <FlatList contentContainerStyle={listas.contenido} data={[...proximas, ...pasadas]} keyExtractor={j => j.id}
              ListHeaderComponent={<View style={listas.encabezado}>
                {enCurso.map(j => <TarjetaJuntada key={j.id} juntada={j} ahora={ahora} destacada />)}
                <PermisoAvisos /><Tablon />{proximas.length === 0 && !enCurso.length && <Texto color={p.gris}>No hay ninguna juntada en vista.</Texto>}
              </View>}
              renderItem={({ item, index }) => (
                <>
                  {index === proximas.length && (
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Subtitulo>Anteriores</Subtitulo><BotonTexto texto="Ver las fotos" alTocar={() => ir({ tipo: "albumes" })} />
                    </View>
                  )}
                  <TarjetaJuntada juntada={item} ahora={ahora} destacada={index === 0 && proximas.length > 0 && !enCurso.length} />
                </>
              )} />
          );
        }}
      </Segun>
      <BotonFlotante texto="Armar juntada" alTocar={() => ir({ tipo: "editarJuntada", juntada: null })} />
    </View>
  );
}

const MIA = { si: "vos vas", no: "vos no podés", quizas: "vos quizás" };

/** Las que se están haciendo, las que vienen y las que ya pasaron (de la más nueva a la más vieja). */
function ordenar(todas: Juntada[], ahora: number): [Juntada[], Juntada[], Juntada[]] {
  const enCurso = todas.filter(j => estaEnCurso(j, ahora)), proximas = todas.filter(j => momentoDe(j, ahora) === "falta");
  const pasadas = todas.filter(j => !enCurso.includes(j) && !proximas.includes(j)).sort((a, b) => momento(b.fecha).getTime() - momento(a.fecha).getTime());
  return [enCurso, proximas, pasadas];
}

/** Va destacada en amarillo la que se está haciendo o, si no hay ninguna, la próxima. */
function TarjetaJuntada({ juntada: j, destacada, ahora }: { juntada: Juntada; destacada: boolean; ahora: number }) {
  const p = usePaleta();
  const enCurso = estaEnCurso(j, ahora), yaFue = !j.cancelada && momentoDe(j, ahora) === "ya fue";
  const amarilla = enCurso || (destacada && !j.cancelada);
  const van = j.partido ? lugares(j, j.partido) : cuantosVan(j);
  const suave = amarilla ? p.sobreFuerte : p.gris;
  const juegos = j.cosas.filter(c => c.tipo === "juego").map(c => c.texto).join(", ");
  const tipo = j.partido ? `Fútbol ${j.partido.lado} vs ${j.partido.lado}` : j.tipo === "juegos" ? juegos || "Juegos de mesa" : "";
  return (
    <Pressable onPress={() => ir({ tipo: "juntada", id: j.id })} accessibilityRole="button" android_ripple={{ color: p.linea }} style={[e.tarjeta, { backgroundColor: amarilla ? p.fuerte : p.panel }]}>
      {enCurso && <Texto letra="boton" color={suave}>En curso</Texto>}
      <Texto letra="titulo">{j.titulo}</Texto>
      {!!tipo && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icono nombre={j.partido ? "pelota" : "dado"} color={suave} tamano={20} /><Texto fuerte color={suave} numberOfLines={2} style={{ flex: 1 }}>{tipo}</Texto>
        </View>
      )}
      <Texto>{fechaLinda(j.fecha)}</Texto>
      {!!j.lugar && <Texto color={suave}>{j.lugar}</Texto>}
      {j.cancelada ? <Texto color={p.mal}>Cancelada</Texto> : <Texto letra="boton" color={suave}>{yaFue ? `Ya fue · Iban ${van}` : `Van ${van} · ${j.mi_respuesta ? MIA[j.mi_respuesta] : "falta tu respuesta"}`}</Texto>}
      {enCurso && <SubirFotos juntada={j.id} sobreAmarillo />}
    </Pressable>
  );
}

const e = StyleSheet.create({ tarjeta: { borderRadius: 14, padding: 16, gap: 4, overflow: "hidden" } });
