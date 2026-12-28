import { useState } from "react";
import { FlatList, View } from "react-native";
import { BotonFlotante, BotonTexto, Chico, Filtro, Inicial, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { ir, useEsAdmin } from "../../estado";
import { abrirMapa } from "../../externo";
import { listas } from "../../tema";
import type { Casa, Integrante } from "../../tipos";
import { Invitar } from "./Invitar";

export function Grupo() {
  const [casas, setCasas] = useState(false);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
        <Filtro texto="Integrantes" elegido={!casas} alTocar={() => setCasas(false)} />
        <Filtro texto="Casas" elegido={casas} alTocar={() => setCasas(true)} />
      </View>
      {casas ? <Casas /> : <Integrantes />}
    </View>
  );
}

function Integrantes() {
  const carga = useCarga<Integrante[]>("piedra_grupo_lista");
  const esAdmin = useEsAdmin();
  const detalle = (i: Integrante) => !i.unido ? "Todavía no se unió"
    : i.sobre || (i.juegos.length === 0 ? "Sin juegos cargados" : i.juegos.length === 1 ? "1 juego" : `${i.juegos.length} juegos`);
  return (
    <Segun carga={carga} vacio="Todavía no hay nadie.">
      {gente => (
        <FlatList contentContainerStyle={listas.contenido} data={gente} keyExtractor={i => i.id} ListHeaderComponent={esAdmin ? <Invitar /> : undefined} renderItem={({ item: i }) => (
          <Tarjeta alTocar={() => ir({ tipo: "integrante", id: i.id })} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14 }}>
            <Inicial nombre={i.nombre} />
            <View style={{ flex: 1 }}><Texto letra="subtitulo">{i.nombre + (i.yo ? " (vos)" : "")}</Texto><Chico>{detalle(i)}</Chico></View>
          </Tarjeta>
        )} />
      )}
    </Segun>
  );
}

function Casas() {
  const carga = useCarga<Casa[]>("piedra_casas_lista");
  return (
    <View style={{ flex: 1 }}>
      <Segun carga={carga} vacio="Todavía no hay casas. Cargá la tuya para poder elegirla al armar una juntada.">
        {casas => (
          <FlatList contentContainerStyle={listas.contenido} data={casas} keyExtractor={c => c.id} renderItem={({ item: c }) => (
            <Tarjeta>
              <Texto letra="titulo">{c.nombre}</Texto>
              {!!c.direccion && <Texto>{c.direccion}</Texto>}
              {!!c.notas && <Chico>{c.notas}</Chico>}
              <View style={{ flexDirection: "row" }}>
                {!!c.direccion && <BotonTexto texto="Cómo llegar" alTocar={() => abrirMapa(c.direccion)} />}
                {c.editable && <BotonTexto texto="Editar" alTocar={() => ir({ tipo: "editarCasa", casa: c })} />}
              </View>
            </Tarjeta>
          )} />
        )}
      </Segun>
      <BotonFlotante texto="Agregar casa" alTocar={() => ir({ tipo: "editarCasa", casa: null })} />
    </View>
  );
}
