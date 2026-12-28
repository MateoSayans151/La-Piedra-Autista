import { FlatList } from "react-native";
import { Segun, useCarga } from "../../componentes/carga";
import { FilaEntrada } from "../../componentes/filas";
import { useDonde } from "../../estado";
import { listas } from "../../tema";
import type { EntradaWiki, SeccionWiki } from "../../tipos";

/** Las páginas de un capítulo o de un diario. */
export function VerGrupo({ seccion, grupo }: { seccion: SeccionWiki; grupo: string }) {
  const carga = useCarga<EntradaWiki[]>("krabor_wiki_lista", { p_seccion: seccion, ...useDonde() });
  return (
    <Segun carga={carga} vacio="Vacío.">
      {todas => <FlatList contentContainerStyle={[listas.contenido, { gap: 6 }]} data={todas.filter(e => e.grupo === grupo)} keyExtractor={e => e.id} renderItem={({ item }) => <FilaEntrada entrada={item} />} />}
    </Segun>
  );
}
