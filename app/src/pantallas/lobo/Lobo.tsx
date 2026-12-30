import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, BotonBorde, BotonIcono, Chico, Tarjeta, Texto } from "../../componentes/basicos";
import { Esperando, useCarga } from "../../componentes/carga";
import { Campo, Formulario } from "../../componentes/formulario";
import { Mensajes } from "../../componentes/Mensajes";
import { ParaCopiar } from "../../componentes/ParaCopiar";
import { ir, useEstado, verEstado, volver } from "../../estado";
import { codigoDe, legible, soyDelGrupo } from "../../lobo/nube";
import { MAXIMO, MINIMO } from "../../lobo/reglas";
import { soltarEnlace } from "../../lobo/telefono";
import { paletaLobo as p } from "../../lobo/tema";
import type { Puntaje } from "../../lobo/tipos";
import { useSala } from "../../lobo/useSala";
import { useHistorial } from "../../navegador";
import { Emblema, Paisaje } from "./dibujos";
import { Panel, Titulo } from "./piezas";
import { Reglas } from "./Reglas";
import { Sala } from "./Sala";

/* Hombre Lobo. La base decide todo (supabase/9-lobo.sql); acá se muestra lo que manda. */

/** La tarjeta para el Arcade. */
export function TarjetaLobo() {
  const { valor } = useCarga<Puntaje[]>("lobo_estadisticas_lista");
  const mio = valor?.find(x => x.yo);
  return (
    <Tarjeta alTocar={() => ir({ tipo: "lobo" })} style={{ backgroundColor: p.fondo, flexDirection: "row", alignItems: "center", gap: 14 }}>
      <Emblema rol="lobo" tamano={64} />
      <View style={{ flex: 1, gap: 2 }}>
        <Titulo tamano={22}>Hombre Lobo</Titulo>
        <Chico color={p.texto}>{`De ${MINIMO} a ${MAXIMO}, cada uno con su celular. Pueden entrar amigos que no son del grupo.`}</Chico>
        {mio && <Chico color={p.acento}>{`Ganaste ${mio.ganadas} de ${mio.partidas}`}</Chico>}
      </View>
    </Tarjeta>
  );
}

const TODAS = [true, true, true, true, true, true, true], LLENA = () => 1;

/** La pantalla para quien es del grupo: crear una sala o entrar con un código. */
export function Lobo() {
  const sala = useSala();
  if (sala.vista) return <Sala sala={sala} vista={sala.vista} alCerrar={volver} />;
  if (!sala.afuera) return <Portada><Esperando /></Portada>;
  return <Inicio sala={sala} />;
}

function Inicio({ sala }: { sala: ReturnType<typeof useSala> }) {
  const [codigo, setCodigo] = useState("");
  return (
    <Portada alVolver={volver}>
      <Formulario>
        {sala.afuera === "echado" && <Texto color={p.mal}>Te sacaron de la sala.</Texto>}
        <Texto>Un juego de mentir en la cara. Hay lobos escondidos en el pueblo: hay que encontrarlos antes de que se coman a todos.</Texto>
        <Boton ancho texto={sala.ocupado ? "Un momento…" : "Crear una sala"} apagado={sala.ocupado} alTocar={() => void sala.crear()} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
          <Campo style={{ flex: 1 }} nombre="Código de una sala" valor={codigo} alCambiar={setCodigo} autoCapitalize="characters" autoCorrect={false} />
          <BotonBorde texto="Entrar" style={{ height: 52, alignSelf: "flex-end" }} apagado={codigoDe(codigo).length !== 6 || sala.ocupado} alTocar={() => void sala.entrar(codigoDe(codigo))} />
        </View>
        <Puntajes />
        <Panel titulo="Cómo se juega" abierto={false}><Reglas /></Panel>
      </Formulario>
    </Portada>
  );
}

function Puntajes() {
  const { valor } = useCarga<Puntaje[]>("lobo_estadisticas_lista");
  if (!valor?.length) return null;
  return (
    <Panel titulo="Quién ganó más">
      {valor.slice(0, 10).map((x, i) => (
        <View key={x.id} style={{ flexDirection: "row", gap: 10 }}>
          <Texto color={p.gris} style={{ width: 22 }}>{i + 1}</Texto>
          <Texto fuerte={x.yo} style={{ flex: 1 }} numberOfLines={1}>{x.nombre}</Texto>
          <Texto color={p.acento}>{`${x.ganadas} de ${x.partidas}`}</Texto>
        </View>
      ))}
    </Panel>
  );
}

/**
 * Lo que se abre con el enlace de una sala (…/#lobo=código). Un invitado pone un apodo y juega; quien es del grupo entra con su nombre.
 * No carga nada del grupo: los pedidos de un invitado son solo los del juego.
 */
export function EnlaceLobo({ codigo }: { codigo: string }) {
  const bordes = useSafeAreaInsets();
  const sala = useSala();
  const { vista, afuera } = sala;
  const [apodo, setApodo] = useState("");
  const [otro, setOtro] = useState(codigo);
  const [termino, setTermino] = useState(false);   // estuvo jugando y salió
  const miembro = soyDelGrupo();
  const estuvo = useRef(false), probo = useRef("");
  const esEsta = !!vista && [vista.sala.codigo, vista.sala.entro].includes(codigo);
  useHistorial(useEstado(e => e.dialogos.length), cerrarDialogo);

  useEffect(() => { setOtro(codigo); setTermino(false); estuvo.current = false; }, [codigo]);   // abrieron otro enlace
  useEffect(() => { if (esEsta) estuvo.current = true; else if (afuera && estuvo.current) setTermino(true); }, [esEsta, afuera]);
  // Quien es del grupo entra directo
  useEffect(() => {
    if (!miembro || esEsta || probo.current === codigo || (!vista && !afuera)) return;
    probo.current = codigo;
    void sala.entrar(codigo);
  }, [miembro, esEsta, vista, afuera, codigo]);

  const entrar = async () => {
    const r = await sala.entrar(codigoDe(otro), miembro ? undefined : apodo);
    if (r?.d && codigoDe(otro) !== codigo) location.hash = `lobo=${codigoDe(otro)}`;   // para que al recargar vuelva a esta sala
    if (r?.d) { setTermino(false); estuvo.current = true; }
  };

  // Con el código escrito a mano, la sala vale aunque la dirección todavía sea la del enlace
  if (vista && (esEsta || estuvo.current)) return <View style={{ flex: 1, paddingBottom: bordes.bottom, backgroundColor: p.fondo }}><Sala sala={sala} vista={vista} /><Mensajes /><ParaCopiar /></View>;
  if (!vista && !afuera) return <Portada><Esperando /></Portada>;
  return (
    <Portada>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Formulario>
          {afuera === "echado" ? <Texto color={p.mal}>Te sacaron de la sala.</Texto>
            : termino ? <Texto>Saliste de la sala. ¡Gracias por jugar!</Texto>
            : <Texto>{miembro ? "Entrá a la sala con tu nombre del grupo." : "Te invitaron a jugar. Poné un apodo y entrás: no hay que registrarse ni instalar nada."}</Texto>}
          {!miembro && <Campo nombre="Tu apodo" valor={apodo} alCambiar={setApodo} maxLength={16} autoCapitalize="words" autoCorrect={false} />}
          <Campo nombre="Código de la sala" valor={otro} alCambiar={setOtro} autoCapitalize="characters" autoCorrect={false} />
          <Boton ancho texto={sala.ocupado ? "Entrando…" : "Entrar a jugar"} apagado={sala.ocupado || codigoDe(otro).length !== 6 || (!miembro && !apodo.trim())} alTocar={() => void entrar()} />
          {miembro ? <BotonBorde ancho texto="Ir a La Piedra" alTocar={soltarEnlace} />
            : codigo && <Chico>{`Si sos de La Piedra y tenés la app, también podés entrar desde ahí con el código ${legible(codigo)}, y la partida te suma.`}</Chico>}
          <Panel titulo="Cómo se juega" abierto={false}><Reglas /></Panel>
        </Formulario>
        <Mensajes />
      </KeyboardAvoidingView>
    </Portada>
  );
}
function cerrarDialogo() { const { dialogos } = verEstado(); dialogos.at(-1)?.(); return dialogos.length > 0; }

/** El pueblo de noche, con el nombre del juego */
function Portada({ children, alVolver }: { children: React.ReactNode; alVolver?: () => void }) {
  const bordes = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: p.fondo }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: bordes.top, backgroundColor: "#1A2150" }}>
        <Paisaje fase="espera" paso={0} vivos={TODAS} queda={LLENA} />
        <View style={{ position: "absolute", top: bordes.top + 4, left: alVolver ? 0 : 14, flexDirection: "row" }}>
          {alVolver && <BotonIcono icono="atras" nombre="Volver" alTocar={alVolver} />}
          <Titulo tamano={34} style={{ paddingTop: 6 }}>{"Hombre\nLobo"}</Titulo>
        </View>
      </View>
      {children}
    </View>
  );
}
