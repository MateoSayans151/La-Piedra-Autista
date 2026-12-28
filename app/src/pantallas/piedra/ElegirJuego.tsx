import { FlatList } from "react-native";
import { BotonTexto, Chico, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { Dialogo } from "../../componentes/dialogos";
import { FilaJuego } from "../../componentes/FilaJuego";
import { datosDe, sirvePara } from "../../componentes/VerJuego";
import { ir } from "../../estado";
import { usePaleta } from "../../tema";
import type { Juego, Juntada } from "../../tipos";
import { agregarCosa } from "./AgregarCosa";

/** Muestra los juegos del grupo: primero los que sirven para la cantidad de gente que va. */
export function ElegirJuego({ juntada: j, alCerrar }: { juntada: Juntada; alCerrar: () => void }) {
  const p = usePaleta();
  const juegos = useCarga<Juego[]>("piedra_juegos_todos").valor ?? [];
  const van = j.respuestas.filter(r => r.respuesta === "si").map(r => r.id);
  const yaEstan = j.cosas.map(c => c.juego);
  const puntos = (g: Juego) => (sirvePara(g, van.length) ? 2 : 0) + (van.includes(g.duenio_id) ? 1 : 0);
  const lista = juegos.filter(g => !yaEstan.includes(g.id)).sort((a, b) => puntos(b) - puntos(a));
  return (
    <Dialogo titulo="¿Qué se juega?" alCerrar={alCerrar}>
      <Chico>{`Por ahora van ${van.length}. Los que sirven para esa cantidad aparecen primero.`}</Chico>
      <FlatList data={lista} keyExtractor={g => g.id} contentContainerStyle={{ gap: 6 }}
        ListEmptyComponent={<Texto>No quedan juegos para agregar.</Texto>}
        ListFooterComponent={<BotonTexto texto="Cargar un juego nuevo" alTocar={() => { alCerrar(); ir({ tipo: "editarJuego", juego: null }); }} />}
        renderItem={({ item: g }) => {
          const sirve = sirvePara(g, van.length);
          const datos = [datosDe(g), `de ${g.duenio}${van.includes(g.duenio_id) ? "" : " (todavía no confirmó)"}`, sirve ? "" : "no da la cantidad"];
          return <FilaJuego juego={g} detalle={datos.filter(Boolean).join(" · ")} colorDetalle={sirve ? undefined : p.mal}
            alTocar={() => { alCerrar(); void agregarCosa(j.id, "juego", g.nombre, g.id, g.mio); }} />;
        }} />
    </Dialogo>
  );
}
