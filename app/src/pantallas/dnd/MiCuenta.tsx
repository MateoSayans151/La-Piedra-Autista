import { useState } from "react";
import { View } from "react-native";
import { BotonTexto, Chico, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { Confirmar } from "../../componentes/dialogos";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { PermisoAvisos } from "../../componentes/PermisoAvisos";
import { cerrar, ir, useEsAdmin, useEstado } from "../../estado";
import { propia, rpc } from "../../nube";
import { usePaleta } from "../../tema";
import type { MiMundo } from "../../tipos";

/** Quién soy en cada mundo de este celular, los avisos y salir. */
export function MiCuenta() {
  const p = usePaleta();
  const yo = useEstado(e => e.yo);
  const esAdmin = useEsAdmin();
  const [salir, setSalir] = useState(false);
  if (!yo) return null;
  const mundos = yo.mundos ?? [];
  return (
    <Formulario>
      <PermisoAvisos ajustes />
      {mundos.length > 0 && <View style={{ gap: 10 }}>
        <Subtitulo>Quién soy en cada mundo</Subtitulo>
        {mundos.map(m => (
          <Tarjeta key={m.id}>
            <Chico>{m.nombre + (m.es_dm ? " · lo dirigís" : "")}</Chico>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Texto letra="titulo" style={{ flex: 1 }}>{m.soy}</Texto>
              <BotonTexto texto="Cambiar" alTocar={() => ir({ tipo: "miNombre", mundo: m })} />
            </View>
          </Tarjeta>
        ))}
      </View>}
      {esAdmin && <BotonTexto texto="Ver registro de errores" alTocar={() => ir({ tipo: "errores" })} />}
      <BotonTexto texto="Salir en este celular" color={p.mal} alTocar={() => setSalir(true)} />
      {salir && <Confirmar pregunta="¿Salir en este celular?" detalle={detalleDeSalir(mundos)} si="Salir" alCerrar={() => setSalir(false)} que={async () => { await rpc(propia("salir")); await cerrar(); }} />}
    </Formulario>
  );
}

const detalleDeSalir = (mundos: MiMundo[]) => mundos.some(m => m.es_dm)
  ? "Dirigís un mundo: antes de salir, generá en Mesa un código a tu nombre para poder volver. En los mundos donde jugás, pedíselo a su DM."
  : "No se borra nada tuyo, pero para volver vas a necesitar un código nuevo del DM de cada mundo.";

/** Cómo me ven los demás en un mundo. */
export function MiNombre({ mundo }: { mundo: MiMundo }) {
  const [nombre, setNombre] = useState(mundo.soy);
  return (
    <Formulario>
      <Chico>{`Así te ven los demás en ${mundo.nombre}.`}</Chico>
      <Campo nombre="Nombre o apodo" valor={nombre} alCambiar={setNombre} autoCapitalize="words" maxLength={60} />
      <Guardar texto="Guardar" listo={!!nombre.trim()} que={() => rpc("dragones_nombre", { p_mundo: mundo.id, p_nombre: nombre })} />
    </Formulario>
  );
}
