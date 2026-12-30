import { APP } from "@app/datos";
import { useState } from "react";
import { Switch, View } from "react-native";
import { activarAvisos, apagarAvisos, callar, useCallado, useSituacion } from "../avisosPush";
import { hacer } from "../estado";
import { esIphone } from "../navegador";
import { propia, rpc } from "../nube";
import { usePaleta } from "../tema";
import { Boton, BotonTexto, Chico, Tarjeta, Texto } from "./basicos";

const REHABILITAR = esIphone
  ? `Los avisos están bloqueados. Para recibirlos, en el iPhone entrá a Ajustes → Notificaciones → ${APP.nombre} y activá «Permitir notificaciones».`
  : "Los avisos están bloqueados. Para recibirlos, tocá el dibujito que está al lado de la dirección de la página, buscá «Notificaciones» y permitilas.";
const DESDE_EL_ICONO = `Para que te lleguen los avisos, abrí ${APP.nombre} desde el ícono de la pantalla de inicio. Si todavía no lo agregaste: Compartir → «Agregar a inicio», y ahí entrás con un código que te da ${APP.textos.quienDaCodigos}.`;

const alBorde = { marginLeft: -12, marginBottom: -8 };   // un botón de solo texto, alineado con lo de arriba

/** Los avisos con la app cerrada, en la versión web: una tarjeta en la pantalla principal que se puede cerrar y, en `ajustes`, el interruptor. */
export function PermisoAvisos({ ajustes = false }: { ajustes?: boolean }) {
  const p = usePaleta();
  const como = useSituacion();
  const callado = useCallado();
  const [ocupado, setOcupado] = useState(false);
  const conEspera = async (que: () => Promise<unknown>) => { setOcupado(true); await hacer("avisos web", que); setOcupado(false); };
  const activar = () => void conEspera(activarAvisos);

  if (como === "nada") return null;
  if (!ajustes) {
    if (como === "activos" || como === "viejo" || callado) return null;
    return (
      <Tarjeta>
        <Texto>{como === "instalar" ? DESDE_EL_ICONO : como === "rechazados" ? REHABILITAR : APP.textos.invitarAvisos}</Texto>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {como === "apagados" && <Boton texto="Activar avisos" apagado={ocupado} alTocar={activar} style={{ alignSelf: "center" }} />}
          <BotonTexto style={como === "apagados" ? { alignSelf: "center" } : alBorde} texto={como === "apagados" ? "Ahora no" : "Entendido"} alTocar={callar} />
        </View>
      </Tarjeta>
    );
  }

  const prendidos = como === "activos";
  return (
    <Tarjeta>
      {(prendidos || como === "apagados") && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}><Texto fuerte>Activar avisos</Texto><Chico>Te llegan aunque la app esté cerrada.</Chico></View>
          <Switch value={prendidos} disabled={ocupado} onValueChange={v => v ? activar() : void conEspera(apagarAvisos)} accessibilityLabel="Activar avisos"
            trackColor={{ false: p.linea, true: p.fuerte }} thumbColor={p.oscura ? p.gris : p.panel} {...{ activeThumbColor: p.texto }} />
        </View>
      )}
      {prendidos && <BotonTexto style={alBorde} texto="Mandarme uno de prueba" apagado={ocupado} alTocar={() => void conEspera(() => rpc(propia("push_probar")))} />}
      {como === "rechazados" && <Texto>{REHABILITAR}</Texto>}
      {como === "instalar" && <Texto>{DESDE_EL_ICONO}</Texto>}
      {como === "viejo" && <Texto>Para recibir avisos, el iPhone necesita iOS 16.4 o más nuevo.</Texto>}
    </Tarjeta>
  );
}
