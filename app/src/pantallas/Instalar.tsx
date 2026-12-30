import { APP } from "@app/datos";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { BotonBorde, BotonTexto, Chico, Texto } from "../componentes/basicos";
import { Formulario } from "../componentes/formulario";
import { copiar, direccionActual, useInvitacion } from "../navegador";
import { usePaleta } from "../tema";

/**
 * Lo primero que ve quien abre el enlace en un iPhone. Va antes de entrar porque Safari y el ícono
 * guardan las cosas por separado: quien entra en Safari y después agrega el ícono, ahí queda afuera.
 */
export function Instalar({ seguir }: { seguir: () => void }) {
  const p = usePaleta();
  const conInvitacion = useInvitacion() !== "";
  const [copiado, setCopiado] = useState("");
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <Formulario centrado>
        <View style={{ backgroundColor: p.fuerte, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, alignSelf: "flex-start" }}><Texto letra="enorme" color={p.sobreFuerte}>{APP.nombreEntero}</Texto></View>
        <Texto>Antes de entrar, agregala a tu pantalla de inicio. Queda como una app más.</Texto>
        <View style={{ gap: 14 }}>
          <Paso numero={1} detalle="Si no lo ves, tocá primero los tres puntitos.">Tocá Compartir <Compartir /></Paso>
          <Paso numero={2} detalle="Está más abajo en la lista. Si aparece «Abrir como app web», dejalo activado.">Elegí «Agregar a inicio»</Paso>
          <Paso numero={3} detalle={APP.textos.alAbrirElIcono}>Abrí {APP.nombre} desde el ícono nuevo</Paso>
        </View>
        {conInvitacion && (
          <View style={{ gap: 8 }}>
            <Chico>Por las dudas, copiá el enlace: si al abrir el ícono te pide la invitación, lo pegás.</Chico>
            <BotonBorde texto={copiado || "Copiar enlace"} alTocar={async () => setCopiado(await copiar(direccionActual()) ? "Enlace copiado" : "No se pudo copiar")} />
          </View>
        )}
        <View style={{ gap: 0, alignItems: "center" }}>
          <BotonTexto style={{ alignSelf: "center" }} texto="Usarla igual en el navegador" alTocar={seguir} />
          <Chico style={{ textAlign: "center" }}>Si después agregás el ícono, vas a necesitar un código para entrar ahí.</Chico>
        </View>
      </Formulario>
    </SafeAreaView>
  );
}

function Paso({ numero, detalle, children }: { numero: number; detalle: string; children: ReactNode }) {
  const p = usePaleta();
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: p.fuerte, alignItems: "center", justifyContent: "center" }}><Texto fuerte color={p.sobreFuerte}>{numero}</Texto></View>
      <View style={{ flex: 1, paddingTop: 4 }}><Texto fuerte>{children}</Texto><Chico>{detalle}</Chico></View>
    </View>
  );
}

/** El dibujo del botón Compartir del iPhone: un cuadrado con una flecha para arriba. */
function Compartir() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" style={{ marginBottom: -3 }}>
      <Path d="M8,9 H5.5 V21.5 H18.5 V9 H16 M12,15 V2.5 M8,6 L12,2.5 L16,6" stroke={usePaleta().acento} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
