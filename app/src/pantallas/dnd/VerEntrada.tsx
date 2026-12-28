import { ScrollView } from "react-native";
import { Chico, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { TextoRico } from "../../componentes/TextoRico";
import { useDonde } from "../../estado";
import type { PaginaWiki } from "../../tipos";

/** Una página de la wiki. */
export function VerEntrada({ id }: { id: string }) {
  const carga = useCarga<PaginaWiki | null>("krabor_wiki_leer", { p_id: id, ...useDonde() });
  return (
    <Segun carga={carga} vacio="Esta página ya no existe.">
      {v => v && (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 8 }}>
          <Texto letra="grande">{v.titulo}</Texto>
          <Chico>{v.grupo + (v.secreto ? " · solo lo ve el DM" : "")}</Chico>
          {v.contenido.trim() ? <TextoRico texto={v.contenido} /> : <Chico>Esta página no tiene texto.</Chico>}
        </ScrollView>
      )}
    </Segun>
  );
}
