import { FlatList, View } from "react-native";
import { Chico, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Mini } from "../../componentes/FotosJuntada";
import { ir } from "../../estado";
import { fechaLinda } from "../../fechas";
import { listas } from "../../tema";
import type { ResumenAlbum } from "../../tipos/fotos";

/** Las juntadas que tienen fotos, también las de hace mucho. */
export function Albumes() {
  const carga = useCarga<ResumenAlbum[]>("piedra_albumes_lista");
  return (
    <Segun carga={carga} vacio="Todavía no hay fotos. Se suben desde una juntada que ya haya empezado.">
      {albumes => (
        <FlatList contentContainerStyle={listas.contenido} data={albumes} keyExtractor={a => a.id} renderItem={({ item: a }) => {
          const abrir = () => ir({ tipo: "album", juntada: a.id });
          return (
            <Tarjeta alTocar={abrir} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 12 }}>
              <View style={{ width: 72, height: 72 }}><Mini foto={{ id: a.tapa, autor: null }} alTocar={abrir} /></View>
              <View style={{ flex: 1 }}>
                <Texto fuerte numberOfLines={2}>{a.titulo}</Texto>
                <Chico>{fechaLinda(a.fecha)}</Chico>
                <Chico>{a.cuantas === 1 ? "1 foto" : `${a.cuantas} fotos`}</Chico>
              </View>
            </Tarjeta>
          );
        }} />
      )}
    </Segun>
  );
}
