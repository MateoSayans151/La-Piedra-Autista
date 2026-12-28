import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { BotonFlotante, Subtitulo, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Icono } from "../../componentes/iconos";
import { cuantosVan, lugares } from "../../componentes/Partido";
import { PermisoAvisos } from "../../componentes/PermisoAvisos";
import { Tablon } from "./Tablon";
import { ir } from "../../estado";
import { fechaLinda, separar } from "../../fechas";
import { listas, usePaleta } from "../../tema";
import type { Juntada } from "../../tipos";

export function Juntadas() {
  const p = usePaleta();
  const carga = useCarga<Juntada[]>("piedra_juntadas_todas");
  return (
    <View style={{ flex: 1 }}>
      {!carga.valor?.length && <View style={{ padding: 16, gap: 10 }}><PermisoAvisos /><Tablon /></View>}
      <Segun carga={carga} vacio="No hay ninguna juntada en vista. Tocá «Armar juntada» y al grupo le llega el aviso.">
        {todas => {
          const [proximas, pasadas] = separar(todas, 8);
          return (
            <FlatList contentContainerStyle={listas.contenido} data={[...proximas, ...pasadas]} keyExtractor={j => j.id}
              ListHeaderComponent={<View style={listas.encabezado}><PermisoAvisos /><Tablon />{proximas.length === 0 && <Texto color={p.gris}>No hay ninguna juntada en vista.</Texto>}</View>}
              renderItem={({ item, index }) => (
                <>
                  {index === proximas.length && <Subtitulo>Anteriores</Subtitulo>}
                  <TarjetaJuntada juntada={item} destacada={index === 0 && proximas.length > 0} />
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

/** La próxima juntada va destacada en amarillo. */
function TarjetaJuntada({ juntada: j, destacada }: { juntada: Juntada; destacada: boolean }) {
  const p = usePaleta();
  const amarilla = destacada && !j.cancelada;
  const suave = amarilla ? p.sobreFuerte : p.gris;
  const juegos = j.cosas.filter(c => c.tipo === "juego").map(c => c.texto).join(", ");
  const tipo = j.partido ? `Fútbol ${j.partido.lado} vs ${j.partido.lado}` : j.tipo === "juegos" ? juegos || "Juegos de mesa" : "";
  return (
    <Pressable onPress={() => ir({ tipo: "juntada", id: j.id })} accessibilityRole="button" android_ripple={{ color: p.linea }} style={[e.tarjeta, { backgroundColor: amarilla ? p.fuerte : p.panel }]}>
      <Texto letra="titulo">{j.titulo}</Texto>
      {!!tipo && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icono nombre={j.partido ? "pelota" : "dado"} color={suave} tamano={20} /><Texto fuerte color={suave} numberOfLines={2} style={{ flex: 1 }}>{tipo}</Texto>
        </View>
      )}
      <Texto>{fechaLinda(j.fecha)}</Texto>
      {!!j.lugar && <Texto color={suave}>{j.lugar}</Texto>}
      {j.cancelada ? <Texto color={p.mal}>Cancelada</Texto> : <Texto letra="boton" color={suave}>{`Van ${j.partido ? lugares(j, j.partido) : cuantosVan(j)} · ${j.mi_respuesta ? MIA[j.mi_respuesta] : "falta tu respuesta"}`}</Texto>}
    </Pressable>
  );
}

const e = StyleSheet.create({ tarjeta: { borderRadius: 14, padding: 16, gap: 4, overflow: "hidden" } });
