import { useState } from "react";
import { KeyboardAvoidingView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Boton, BotonTexto, Chico, Texto } from "../../componentes/basicos";
import { Campo, Formulario } from "../../componentes/formulario";
import { Mensajes } from "../../componentes/Mensajes";
import { guardarYo, hacer } from "../../estado";
import { enNavegadorDeAndroid, olvidarInvitacion, useInvitacion } from "../../navegador";
import { ErrorNube, entrarConCodigo, registrar } from "../../nube";
import { usePaleta } from "../../tema";
import type { Perfil } from "../../tipos";

/** La primera pantalla: el nombre y la invitación, que en la web ya viene en el enlace. */
export function Unirse() {
  const p = usePaleta();
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [codigo, setCodigo] = useState("");
  const [conCodigo, setConCodigo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const delEnlace = useInvitacion();
  const [vencida, setVencida] = useState("");   // la invitación del enlace que la base no aceptó
  const [pegada, setPegada] = useState("");
  const pedirInvitacion = !delEnlace || delEnlace === vencida;

  const entrar = async (que: () => Promise<Perfil>) => {
    setOcupado(true);
    const entro = await hacer("entrar", async () => {
      try { await guardarYo(await que()); }
      catch (e) { if (e instanceof ErrorNube && e.sinInvitacion) setVencida(delEnlace); throw e; }
    });
    if (entro) olvidarInvitacion(); else setOcupado(false);
  };
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Formulario centrado>
          <View style={{ backgroundColor: p.fuerte, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, alignSelf: "flex-start" }}><Texto letra="enorme">La Piedra Autista</Texto></View>
          {conCodigo ? <>
            <Texto>Pedile a quien administra el grupo un código para este celular.</Texto>
            <Campo nombre="Código" valor={codigo} alCambiar={setCodigo} autoCapitalize="characters" autoCorrect={false} />
            <Boton ancho texto="Entrar" apagado={!codigo.trim() || ocupado} alTocar={() => entrar(() => entrarConCodigo(codigo))} />
          </> : <>
            <Texto>Las juntadas, las casas y los juegos del grupo.</Texto>
            <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} autoCapitalize="words" />
            <Campo nombre="Apellido (opcional)" valor={apellido} alCambiar={setApellido} autoCapitalize="words" />
            {pedirInvitacion && (
              <View style={{ gap: 6 }}>
                <Campo nombre="Invitación" valor={pegada} alCambiar={setPegada} autoCapitalize="none" autoCorrect={false} />
                <Chico>{delEnlace ? "La invitación de este enlace ya venció. Pedí el enlace nuevo y pegalo acá." : "Pegá el enlace o el mensaje que te mandaron del grupo."}</Chico>
              </View>
            )}
            <Boton ancho texto={ocupado ? "Entrando…" : "Entrar al grupo"} apagado={!nombre.trim() || ocupado} alTocar={() => entrar(() => registrar(nombre, apellido, pedirInvitacion ? pegada : delEnlace))} />
          </>}
          <BotonTexto style={{ alignSelf: "center" }} texto={conCodigo ? "Soy nuevo en el grupo" : "Ya estaba y cambié de celular"} alTocar={() => setConCodigo(!conCodigo)} />
          {enNavegadorDeAndroid && <Chico style={{ textAlign: "center" }}>Para tenerla como una app, tocá el menú del navegador y «Agregar a la pantalla principal».</Chico>}
        </Formulario>
        <Mensajes />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
