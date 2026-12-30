import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { atenderToques, prepararAvisos, revisarAvisos } from "./src/avisos";
import { AtajaErrores } from "./src/componentes/AtajaErrores";
import { Entrada } from "./src/componentes/Entrada";
import { anotarError, vigilarErrores } from "./src/errores";
import { actualizar, cambiar, fallo, guardarYo, useEstado } from "./src/estado";
import { Navegacion } from "./src/navegacion";
import { enSafariDeIphone, useMarco } from "./src/navegador";
import { useEnlaceLobo } from "./src/lobo/telefono";
import { paletaLobo } from "./src/lobo/tema";
import { ErrorNube, iniciar, perfilGuardado, rpc } from "./src/nube";
import { Instalar } from "./src/pantallas/Instalar";
import { EnlaceLobo } from "./src/pantallas/lobo";
import { Unirse } from "./src/pantallas/Unirse";
import { ContextoPaleta, paletas } from "./src/tema";
import type { Perfil } from "./src/tipos";

vigilarErrores();

export default function App() {
  const [lista, setLista] = useState(false);   // ya se leyó lo guardado en el celular
  const [sinInstalar, setSinInstalar] = useState(false);   // en iPhone, eligió seguir en el navegador
  const adentro = useEstado(e => e.yo !== null);
  const enDnd = useEstado(e => e.enDnd);
  const enLobo = useEstado(e => e.pila.at(-1)?.tipo === "lobo");
  const salaLobo = useEnlaceLobo();   // abrieron el enlace de una sala: va directo al juego, sin pasar por el grupo
  const paleta = salaLobo || (adentro && enLobo) ? paletaLobo : adentro && enDnd ? paletas.dnd : paletas.piedra;
  useMarco(paleta);

  useEffect(() => {
    iniciar().then(() => cambiar({ yo: perfilGuardado() })).catch(e => anotarError("abrir", e)).finally(() => setLista(true));
  }, []);

  return (
    <SafeAreaProvider>
      <ContextoPaleta.Provider value={paleta}>
        <StatusBar style={paleta.oscura ? "light" : "dark"} />
        <View style={[{ flex: 1, backgroundColor: paleta.fondo }, Platform.OS === "web" && { width: "100%", maxWidth: 520, alignSelf: "center" }]}>
          <AtajaErrores>
            {lista && (salaLobo ? <EnlaceLobo codigo={salaLobo} /> : adentro ? <Adentro /> : enSafariDeIphone && !sinInstalar ? <Instalar seguir={() => setSinInstalar(true)} /> : <Unirse />)}
          </AtajaErrores>
        </View>
        {!salaLobo && <AtajaErrores callado><Entrada /></AtajaErrores>}
      </ContextoPaleta.Provider>
    </SafeAreaProvider>
  );
}

/** Lo que pasa mientras alguien está adentro del grupo: avisos y datos al día. */
function Adentro() {
  const version = useEstado(e => e.version);

  useEffect(() => {
    void prepararAvisos();
    return atenderToques();
  }, []);

  useEffect(() => {
    const mirar = async () => {
      if (AppState.currentState !== "active") return;
      try { if (await revisarAvisos()) actualizar(); } catch (e) { anotarError("avisos", e); }
    };
    void mirar();
    const reloj = setInterval(mirar, 60_000);
    const vuelta = AppState.addEventListener("change", s => { if (s === "active") actualizar(); });
    return () => { clearInterval(reloj); vuelta.remove(); };
  }, []);

  // Quién soy puede cambiar: me dieron acceso a D&D, me sacaron del grupo…
  useEffect(() => {
    rpc<Perfil>("piedra_perfil").then(guardarYo).catch(e => { if (e instanceof ErrorNube) void fallo("perfil", e); });
  }, [version]);

  return <Navegacion />;
}
