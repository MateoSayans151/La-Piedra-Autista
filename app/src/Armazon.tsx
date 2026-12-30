import { APP } from "@app/datos";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ReactNode } from "react";
import { AppState, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { atenderToques, prepararAvisos, revisarAvisos } from "./avisos";
import { AtajaErrores } from "./componentes/AtajaErrores";
import { anotarError } from "./errores";
import { actualizar, cambiar, fallo, guardarYo, useEstado } from "./estado";
import { enSafariDeIphone, useMarco } from "./navegador";
import { ErrorNube, iniciar, perfilGuardado, propia, rpc } from "./nube";
import { Instalar } from "./pantallas/Instalar";
import { ContextoPaleta, type Paleta } from "./tema";
import type { Perfil } from "./tipos";

/* Lo que las dos apps hacen igual: arrancar, los colores, los avisos y mantenerse al día. */

/** La base de la app: `entrada` es la animación, que va encima de todo lo demás. */
export function Armazon({ paleta = APP.paleta, entrada, children }: { paleta?: Paleta; entrada: ReactNode; children: ReactNode }) {
  useMarco(paleta);
  return (
    <SafeAreaProvider>
      <ContextoPaleta.Provider value={paleta}>
        <StatusBar style={paleta.oscura ? "light" : "dark"} />
        <View style={[{ flex: 1, backgroundColor: paleta.fondo }, Platform.OS === "web" && { width: "100%", maxWidth: 520, alignSelf: "center" }]}>
          <AtajaErrores>{children}</AtajaErrores>
        </View>
        <AtajaErrores callado>{entrada}</AtajaErrores>
      </ContextoPaleta.Provider>
    </SafeAreaProvider>
  );
}

/** Lee lo guardado y elige qué mostrar: `adentro` o, a quien todavía no entró, `afuera` (en iPhone, antes, cómo instalarla). `directo` va en lugar de todo eso. */
export function Puerta({ adentro, afuera, directo }: { adentro: ReactNode; afuera: ReactNode; directo?: ReactNode }) {
  const [lista, setLista] = useState(false);   // ya se leyó lo guardado en el celular
  const [sinInstalar, setSinInstalar] = useState(false);   // en iPhone, eligió seguir en el navegador
  const entro = useEstado(e => e.yo !== null);
  useEffect(() => {
    iniciar().then(() => cambiar({ yo: perfilGuardado() })).catch(e => anotarError("abrir", e)).finally(() => setLista(true));
  }, []);
  if (!lista) return null;
  if (directo) return directo;   // también espera a lo guardado: si no, alguien del grupo entraría como invitado
  if (entro) return <Adentro>{adentro}</Adentro>;
  return enSafariDeIphone && !sinInstalar ? <Instalar seguir={() => setSinInstalar(true)} /> : afuera;
}

/** Lo que pasa mientras alguien está adentro: avisos y datos al día. */
function Adentro({ children }: { children: ReactNode }) {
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

  // Quién soy puede cambiar: me sumaron a otro mundo, me sacaron del grupo…
  useEffect(() => {
    rpc<Perfil>(propia("perfil")).then(guardarYo).catch(e => { if (e instanceof ErrorNube) void fallo("perfil", e); });
  }, [version]);

  return children;
}
