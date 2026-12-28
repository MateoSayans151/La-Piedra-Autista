import { useState } from "react";
import { FlatList, View } from "react-native";
import { BotonBorde, BotonFlotante, BotonTexto, Chico, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { FotoJuego } from "../../componentes/FotoJuego";
import { VerJuego, datosDe, sirvePara } from "../../componentes/VerJuego";
import { ir } from "../../estado";
import { listas, usePaleta } from "../../tema";
import type { Juego } from "../../tipos";

export function Juegos() {
  const [cuantos, setCuantos] = useState(0);   // 0 = todos
  const [abierto, setAbierto] = useState<Juego | null>(null);
  const p = usePaleta();
  const carga = useCarga<Juego[]>("piedra_juegos_todos");
  const redondo = { width: 48, height: 48, paddingHorizontal: 0 };
  return (
    <View style={{ flex: 1 }}>
      <Segun carga={carga} vacio="Todavía no hay juegos. Cargá los que tenés para que el grupo sepa qué se puede jugar.">
        {todos => (
          <FlatList contentContainerStyle={listas.contenido} data={todos.filter(g => cuantos === 0 || sirvePara(g, cuantos))} keyExtractor={g => g.id}
            ListHeaderComponent={
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Texto fuerte style={{ flex: 1 }}>{cuantos === 0 ? "¿Cuántos son?" : `Para ${cuantos}`}</Texto>
                {cuantos > 0 && <BotonTexto texto="Ver todos" alTocar={() => setCuantos(0)} />}
                <BotonBorde texto="−" style={redondo} apagado={cuantos === 0} alTocar={() => setCuantos(cuantos - 1)} />
                <BotonBorde texto="+" style={redondo} alTocar={() => setCuantos(cuantos + 1)} />
              </View>}
            ListEmptyComponent={<Texto color={p.gris}>{`Ninguno sirve para ${cuantos}.`}</Texto>}
            renderItem={({ item }) => <TarjetaJuego juego={item} alTocar={() => setAbierto(item)} />} />
        )}
      </Segun>
      <BotonFlotante texto="Agregar juego" alTocar={() => ir({ tipo: "editarJuego", juego: null })} />
      {abierto && <VerJuego juego={abierto} alCerrar={() => setAbierto(null)} />}
    </View>
  );
}

function TarjetaJuego({ juego: g, alTocar }: { juego: Juego; alTocar: () => void }) {
  const p = usePaleta();
  const datos = datosDe(g);
  const texto = g.descripcion || g.notas;
  return (
    <Tarjeta alTocar={alTocar} style={{ flexDirection: "row", gap: 14, padding: 12 }}>
      <FotoJuego juego={g} lado={88} />
      <View style={{ flex: 1, gap: 4 }}>
        <Texto letra="titulo">{g.nombre}</Texto>
        {!!datos && <Texto>{datos}</Texto>}
        {!!texto && <Texto color={p.gris} numberOfLines={3}>{texto}</Texto>}
        <Chico color={p.acento}>{g.mio ? "Es tuyo" : `Lo tiene ${g.duenio}`}</Chico>
      </View>
    </Tarjeta>
  );
}
