import { useState } from "react";
import { View } from "react-native";
import { Boton, BotonTexto, Chico, Inicial, Texto } from "../../componentes/basicos";
import { Confirmar } from "../../componentes/dialogos";
import { Formulario } from "../../componentes/formulario";
import { PermisoAvisos } from "../../componentes/PermisoAvisos";
import { cerrar, ir, useEstado } from "../../estado";
import { rpc } from "../../nube";
import { usePaleta } from "../../tema";

export function MiCuenta() {
  const p = usePaleta();
  const yo = useEstado(e => e.yo);
  const [salir, setSalir] = useState(false);
  if (!yo) return null;
  const { id, nombre, sobre = "" } = yo;
  return (
    <Formulario>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}><Inicial nombre={nombre} /><Texto letra="grande" style={{ flex: 1 }}>{nombre}</Texto></View>
      {!!sobre && <Texto>{sobre}</Texto>}
      {yo.admin && <Chico>Administrás el grupo.</Chico>}
      <PermisoAvisos ajustes />
      {id && <Boton texto="Cambiar mi nombre" alTocar={() => ir({ tipo: "editarIntegrante", integrante: { id, nombre, sobre } })} />}
      {yo.admin && <BotonTexto texto="Ver registro de errores" alTocar={() => ir({ tipo: "errores" })} />}
      <BotonTexto texto="Salir en este celular" color={p.mal} alTocar={() => setSalir(true)} />
      {salir && <Confirmar pregunta="¿Salir en este celular?" detalle="Para volver a entrar como vos vas a necesitar un código de quien administra el grupo." si="Salir"
        alCerrar={() => setSalir(false)} que={async () => { await rpc("piedra_salir"); await cerrar(); }} />}
    </Formulario>
  );
}
