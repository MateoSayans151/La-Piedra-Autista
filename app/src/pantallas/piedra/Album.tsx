import { FlatList, View } from "react-native";
import { Chico, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Mini, SubirFotos } from "../../componentes/FotosJuntada";
import { ir } from "../../estado";
import { fechaLinda } from "../../fechas";
import { listas, usePaleta } from "../../tema";
import type { AlbumJuntada, Foto } from "../../tipos/fotos";

const POR_FILA = 3;

/** Todas las fotos de una juntada, en cuadrícula. */
export function Album({ juntada }: { juntada: string }) {
  const p = usePaleta();
  const carga = useCarga<AlbumJuntada>("piedra_fotos_lista", { p_juntada: juntada });
  return (
    <Segun carga={carga} vacio="Esa juntada ya no existe.">
      {a => {
        const filas: Foto[][] = [];
        for (let i = 0; i < a.fotos.length; i += POR_FILA) filas.push(a.fotos.slice(i, i + POR_FILA));
        return (
          <FlatList contentContainerStyle={[listas.contenido, { gap: 4 }]} data={filas} keyExtractor={f => f[0].id}
            ListHeaderComponent={
              <View style={{ gap: 12, paddingBottom: 10 }}>
                <View><Texto letra="grande">{a.titulo}</Texto><Chico>{fechaLinda(a.fecha)}</Chico></View>
                {a.subir ? <Chico>{a.subir}</Chico> : <SubirFotos juntada={juntada} />}
                {!a.fotos.length && <Texto color={p.gris}>Todavía no hay fotos.</Texto>}
              </View>
            }
            renderItem={({ item }) => (
              <View style={{ flexDirection: "row", gap: 4 }}>
                {item.map(f => <Mini key={f.id} foto={f} alTocar={() => ir({ tipo: "foto", juntada, id: f.id })} />)}
                {Array.from({ length: POR_FILA - item.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
              </View>
            )} />
        );
      }}
    </Segun>
  );
}
