import { useState } from "react";
import { View } from "react-native";
import { Boton, BotonTexto, Chico, Tarjeta, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { actualizar, avisar, hacer } from "../../estado";
import { compartirInvitacion } from "../../externo";
import { rpc } from "../../nube";

/** La invitación del grupo: es una sola, sirve para todos y se puede cambiar. Solo la ve quien administra. */
export function Invitar() {
  const [renovar, setRenovar] = useState(false);
  const { valor: codigo, error } = useCarga<string>("piedra_invitacion");   // se pide de antemano: el iPhone solo deja compartir justo al tocar
  return (
    <Tarjeta>
      <Texto letra="subtitulo">Invitar al grupo</Texto>
      <Chico>{error ?? "Quien tenga el enlace puede entrar. Mandalo en privado."}</Chico>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <Boton texto="Compartir invitación" apagado={!codigo} alTocar={() => { if (codigo) void hacer("invitar", () => compartirInvitacion(codigo)); }} />
        <BotonTexto texto="Renovar enlace" apagado={!codigo} alTocar={() => setRenovar(true)} />
      </View>
      {renovar && <Confirmar pregunta="¿Renovar el enlace?" detalle="El que mandaste antes deja de servir. A quienes ya están en el grupo no les cambia nada." si="Renovar" alCerrar={() => setRenovar(false)}
        que={async () => { await rpc("piedra_invitacion_renovar"); actualizar(); avisar("Listo: ahora compartí el enlace nuevo."); }} />}
    </Tarjeta>
  );
}
