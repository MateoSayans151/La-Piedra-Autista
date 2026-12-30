import { APP } from "@app/datos";
import { useState } from "react";
import { KeyboardAvoidingView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Boton, Chico, Texto } from "../../componentes/basicos";
import { D20 } from "../../componentes/D20";
import { Campo, Formulario } from "../../componentes/formulario";
import { Mensajes } from "../../componentes/Mensajes";
import { abrirMundo, actualizar, cambiar, guardarYo, hacer, verEstado } from "../../estado";
import { enNavegadorDeAndroid, olvidarInvitacion, useInvitacion } from "../../navegador";
import { entrarConCodigo } from "../../nube";
import { usePaleta } from "../../tema";

/** La primera pantalla de Dragones. */
export function Bienvenida() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Entrar primera />
        <Mensajes />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Entrar con el código que da el DM. Cada código abre un solo mundo: se usa la primera vez y para sumar otro. */
export function Entrar({ primera }: { primera?: boolean }) {
  const p = usePaleta();
  const delEnlace = useInvitacion();   // en la web, el código puede venir en el enlace
  const [codigo, setCodigo] = useState(delEnlace);
  const [ocupado, setOcupado] = useState(false);
  const entrar = async () => {
    setOcupado(true);
    const antes = verEstado().yo?.mundos ?? [];
    const listo = await hacer("entrar a un mundo", async () => guardarYo(await entrarConCodigo(codigo)));
    if (!listo) return setOcupado(false);
    olvidarInvitacion();
    cambiar({ mensaje: null });   // si antes se equivocó de código, que no quede el cartel
    const nuevo = verEstado().yo?.mundos?.find(m => !antes.some(a => a.id === m.id && a.miembro === m.miembro));
    abrirMundo(nuevo?.id ?? null);
    actualizar();
  };
  return (
    <Formulario centrado>
      {primera && <D20 lado={96} numero="20" borde={p.acento} fondo={p.panel} style={{ alignSelf: "center" }} />}
      {primera && <Texto letra="enorme" color={p.acento} style={{ fontSize: 40, lineHeight: 50, textAlign: "center" }}>{APP.nombre}</Texto>}
      <Texto color={p.gris} style={primera && { textAlign: "center" }}>Poné el código que te dio tu DM. Se pide una sola vez por cada mundo.</Texto>
      <Campo nombre="Código" valor={codigo} alCambiar={setCodigo} autoCapitalize="characters" autoCorrect={false} />
      <Boton ancho texto={ocupado ? "Entrando…" : primera ? "Entrar" : "Entrar a ese mundo"} apagado={!codigo.trim() || ocupado} alTocar={entrar} />
      {primera && enNavegadorDeAndroid && <Chico style={{ textAlign: "center" }}>Para tenerla como una app, tocá el menú del navegador y «Agregar a la pantalla principal».</Chico>}
    </Formulario>
  );
}
