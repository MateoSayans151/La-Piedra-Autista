import { APP } from "@app/datos";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { BotonTexto, Chico, Tarjeta, Texto } from "../componentes/basicos";
import { Segun, useCarga } from "../componentes/carga";
import { Confirmar } from "../componentes/dialogos";
import { actualizar } from "../estado";
import { fechaLinda } from "../fechas";
import { propia, rpc } from "../nube";
import { listas, usePaleta } from "../tema";
import type { ErrorAnotado } from "../tipos";

/** Lo que falló en la app. En La Piedra lo ve quien administra el grupo; en Dragones, quien dirige el primer mundo, e incluye al Oráculo. */
export function Errores() {
  const p = usePaleta();
  const [borrar, setBorrar] = useState(false);
  const carga = useCarga<ErrorAnotado[]>(propia("errores_lista"));
  return (
    <View style={{ flex: 1 }}>
      <Segun carga={carga} vacio="No hay errores anotados.">
        {errores => (
          <FlatList contentContainerStyle={listas.contenido} data={errores} keyExtractor={x => String(x.id)}
            ListHeaderComponent={<Chico>Tocá un error para ver el detalle. Se borran solos a los 30 días.</Chico>}
            ListFooterComponent={<BotonTexto texto="Borrar todo" color={p.mal} alTocar={() => setBorrar(true)} />}
            renderItem={({ item }) => <TarjetaError error={item} />} />
        )}
      </Segun>
      {borrar && <Confirmar pregunta="¿Borrar el registro de errores?" detalle="No se puede deshacer." si="Borrar todo" alCerrar={() => setBorrar(false)}
        que={async () => { await rpc(propia("errores_borrar")); actualizar(); }} />}
    </View>
  );
}

function TarjetaError({ error: x }: { error: ErrorAnotado }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Tarjeta alTocar={() => setAbierto(!abierto)}>
      <Texto fuerte>{x.mensaje}</Texto>
      <Chico>{[x.origen, fechaLinda(x.ultimo), x.veces > 1 ? `${x.veces} veces` : ""].filter(Boolean).join(" · ")}</Chico>
      {abierto && <Chico>{[x.nombre ?? APP.textos.errorDeNadie, x.version, x.detalle].filter(Boolean).join("\n")}</Chico>}
    </Tarjeta>
  );
}
