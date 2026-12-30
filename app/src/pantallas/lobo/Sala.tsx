import { StatusBar } from "expo-status-bar";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Boton, BotonIcono, BotonTexto, Chico, Texto } from "../../componentes/basicos";
import { Confirmar, Dialogo } from "../../componentes/dialogos";
import { usePantallaEncendida } from "../../lobo/telefono";
import { cieloDe, paletaLobo as p } from "../../lobo/tema";
import type { Hecho, Vista } from "../../lobo/tipos";
import type { Sala as Conexion } from "../../lobo/useSala";
import { ROLES, juntar } from "../../lobo/reglas";
import { Paisaje } from "./dibujos";
import { Espera } from "./Espera";
import { Final } from "./Final";
import { Fichas, Panel, Reloj, Renglon, Titulo, nombreDe } from "./piezas";
import { Reglas } from "./Reglas";
import { BotonSecreto, Carta } from "./Secreto";

/** Una sala, de la espera al final. `alCerrar` vuelve a la app sin irse de la sala; por el enlace no hay a dónde volver. */
export function Sala({ sala, vista: v, alCerrar }: { sala: Conexion; vista: Vista; alCerrar?: () => void }) {
  const bordes = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const { fase, ronda } = v.sala;
  const jugando = fase !== "espera" && fase !== "final";
  usePantallaEncendida(true);

  // Cuánto queda de la fase, de 0 a 1: es lo que falta para que se tape la luna
  const dura = useRef(1);
  if (v.sala.hasta) dura.current = Math.max(1, (v.sala.hasta - v.sala.desde) / 1000);
  const queda = useCallback(() => { const f = sala.faltan(); return f === null ? 1 : Math.min(1, f / dura.current); }, [sala.faltan]);

  const titulo = { espera: "Sala de espera", reparto: "Se reparten las cartas", noche: `Noche ${ronda}`, amanecer: "Amanece", debate: `Día ${ronda}`, votacion: "A votar",
    resultado: "Se contaron los votos", cazador: "El último disparo", tiro: "El último disparo", final: "Fin de la partida" }[fase];
  return (
    <View style={{ flex: 1, backgroundColor: p.fondo }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: bordes.top, backgroundColor: cieloDe(fase).cielo }}>
        <Paisaje fase={fase} paso={v.sala.paso} vivos={v.jugadores.filter(j => fase === "espera" || j.juega).map(j => fase === "espera" || j.vivo)} queda={queda} />
        <View style={[e.arriba, { top: bordes.top + 4 }]}>
          {alCerrar && <BotonIcono icono="atras" nombre="Volver" alTocar={alCerrar} />}
          <View style={{ flex: 1, paddingLeft: alCerrar ? 0 : 14, paddingTop: 8 }}>
            <Titulo tamano={26} style={{ maxWidth: 230 }}>{titulo}</Titulo>
            {jugando && <Reloj faltan={sala.faltan} pausa={v.sala.resta !== null} />}
          </View>
        </View>
        <View style={{ position: "absolute", right: 0, top: bordes.top + 78 }}><BotonIcono icono="engranaje" nombre="Opciones" alTocar={() => setMenu(true)} /></View>
      </View>
      {sala.cortado && <Chico color={p.texto} style={e.cortado}>Sin señal. Seguimos intentando…</Chico>}
      {fase === "espera" ? <Espera sala={sala} vista={v} /> : fase === "final" ? <Final sala={sala} vista={v} /> : <Partida key={v.sala.partida} sala={sala} vista={v} />}
      {menu && <Opciones sala={sala} vista={v} alCerrar={() => setMenu(false)} />}
    </View>
  );
}

function Partida({ sala, vista: v }: { sala: Conexion; vista: Vista }) {
  const { fase, ronda } = v.sala;
  const [viendo, setViendo] = useState(false);
  const [vista, setVista] = useState(false);   // ya miró su carta
  const { eleccion } = sala;
  const yo = v.jugadores.find(j => j.n === v.yo.n);
  const vivo = yo?.vivo ?? false, pausa = v.sala.resta !== null;
  const vivos = v.jugadores.filter(j => j.vivo).length;
  const { listo } = v.yo;
  const deEsta = v.cronica.filter(h => h.r === ronda);
  const revelado = (n: number) => { const r = v.jugadores.find(j => j.n === n)?.rol; return r ? `La carta de ${nombreDe(v, n)}: ${ROLES[r].nombre}.` : ""; };

  let cuerpo: ReactNode, boton: ReactNode = null;
  const elegir = vivo && !pausa ? (n: number) => void sala.elegir(n) : undefined;
  switch (fase) {
    case "reparto":
      cuerpo = <>
        <Texto>Mirá tu carta sin que la vea nadie: mantené apretado el botón de abajo y soltalo para taparla.</Texto>
        <Texto color={p.gris}>La podés volver a mirar cuando quieras, durante toda la partida.</Texto>
        <Fichas vista={v} />
      </>;
      boton = vivo && <Boton ancho texto={listo ? `Esperando a los demás (${v.listos} de ${vivos})` : "Ya la vi"} apagado={listo || !vista || pausa} alTocar={() => void sala.listo()} />;
      break;
    case "noche":
      // Esta pantalla no puede depender del rol: ver la nota de `Fichas`
      cuerpo = vivo ? <>
        <Texto>Todos eligen a alguien. En tu carta dice qué hace tu elección.</Texto>
        <Fichas vista={v} solo="vivos" eleccion={eleccion} alElegir={elegir} conNadie />
      </> : <>
        <Texto>{yo?.juega ? "Ya no estás en juego. No digas nada: el pueblo duerme." : "El pueblo duerme. Vos mirás."}</Texto>
        <Fichas vista={v} />
      </>;
      boton = vivo && <Boton ancho texto={listo ? "Listo. Podés cambiar hasta que amanezca" : "Listo"} apagado={listo || eleccion === null || pausa} alTocar={() => void sala.listo()} />;
      break;
    case "amanecer": {
      const muertos = v.cronica.flatMap(h => h.que === "noche" && h.r === ronda ? h.muertos : []);
      cuerpo = <>
        <Titulo tamano={28}>{muertos.length ? `${juntar(muertos.map(n => nombreDe(v, n)))} no ${muertos.length > 1 ? "llegaron" : "llegó"} a la mañana` : "Esta noche no murió nadie"}</Titulo>
        {muertos.map(n => revelado(n) && <Texto key={n}>{revelado(n)}</Texto>)}
        <Texto color={p.gris}>Mantené apretado y mirá tu carta: ahí dice qué pasó con lo que elegiste.</Texto>
      </>;
      break;
    }
    case "debate":
      cuerpo = <>
        <Texto>{ronda === 1 ? "Hablen, pregunten y desconfíen. Después se vota." : "¿Quién miente? Hablen y después voten."}</Texto>
        <Fichas vista={v} />
        <Cronica vista={v} />
      </>;
      boton = vivo && <Boton ancho texto={`${listo ? "Esperando la votación" : "Quiero votar ya"} (${v.listos} de ${Math.floor(vivos / 2) + 1})`} apagado={listo || pausa} alTocar={() => void sala.listo()} />;
      break;
    case "votacion":
      cuerpo = <>
        <Texto>{vivo ? "¿A quién echan? Se va quien junte más votos. Si empatan, no se va nadie." : `El pueblo vota. Ya votaron ${v.listos} de ${vivos}.`}</Texto>
        <Fichas vista={v} solo="vivos" eleccion={eleccion} alElegir={elegir} conNadie />
      </>;
      boton = vivo && <Boton ancho texto={listo ? `Tu voto está. Votaron ${v.listos} de ${vivos}` : "Votar"} apagado={listo || eleccion === null || pausa} alTocar={() => void sala.listo()} />;
      break;
    case "resultado": {
      const h = deEsta.find(h => h.que === "voto");
      cuerpo = h?.que === "voto" && <>
        <Titulo tamano={28}>{h.n ? `El pueblo echó a ${nombreDe(v, h.n)}` : h.empate ? "Empate: no se va nadie" : "No se va nadie"}</Titulo>
        {!!h.n && !!revelado(h.n) && <Texto>{revelado(h.n)}</Texto>}
        <Votos vista={v} hecho={h} />
      </>;
      break;
    }
    case "cazador":
      cuerpo = v.cazador === v.yo.n ? <>
        <Texto>Te sacaron del juego, pero te queda un tiro. ¿A quién le disparás?</Texto>
        <Fichas vista={v} solo="vivos" eleccion={eleccion} alElegir={pausa ? undefined : n => void sala.elegir(n)} conNadie />
      </> : <><Titulo tamano={28}>{`${nombreDe(v, v.cazador)} era el cazador`}</Titulo><Texto>Le queda un tiro, y está eligiendo a quién.</Texto></>;
      boton = v.cazador === v.yo.n && <Boton ancho texto="Disparar" apagado={listo || eleccion === null || pausa} alTocar={() => void sala.listo()} />;
      break;
    case "tiro": {
      const h = deEsta.filter(h => h.que === "tiro").at(-1);
      cuerpo = h?.que === "tiro" && <>
        <Titulo tamano={28}>{h.n ? `${nombreDe(v, h.de)} le disparó a ${nombreDe(v, h.n)}` : `${nombreDe(v, h.de)} no le disparó a nadie`}</Titulo>
        {!!h.n && !!revelado(h.n) && <Texto>{revelado(h.n)}</Texto>}
      </>;
      break;
    }
  }
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        <ScrollView key={v.sala.paso} contentContainerStyle={e.cuerpo} scrollEnabled={!viendo}>
          {pausa && <Texto fuerte color={p.acento}>Partida en pausa.</Texto>}
          {cuerpo}
          {!vivo && fase !== "noche" && <Chico>{yo?.juega ? (v.historia ? "Ya no estás en juego: podés ver las cartas de todos, pero no cuentes nada." : "Ya no estás en juego. No cuentes lo que sabías.") : "Estás mirando. En la próxima jugás."}</Chico>}
          {!vivo && v.historia && <Fichas vista={{ ...v, jugadores: v.jugadores.map(j => ({ ...j, vivo: true, nombre: j.rol ? `${j.nombre} · ${ROLES[j.rol].nombre}` : j.nombre })) }} />}
        </ScrollView>
        {viendo && <Carta vista={v} />}
      </View>
      <View style={e.abajo}>
        <BotonSecreto alCambiar={x => { setViendo(x); if (x) setVista(true); }} />
        {boton}
      </View>
    </View>
  );
}

/** Quién votó a quién, del más votado al menos */
function Votos({ vista: v, hecho }: { vista: Vista; hecho: Extract<Hecho, { que: "voto" }> }) {
  const por = new Map<number, number[]>();
  for (const [de, a] of hecho.votos) por.set(a, [...por.get(a) ?? [], de]);
  if (!por.size) return <Texto color={p.gris}>No votó nadie.</Texto>;
  return <View style={{ gap: 10 }}>{[...por].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]).map(([a, quienes]) => (
    <View key={a} style={e.votos}>
      <Titulo tamano={26} style={{ minWidth: 34, textAlign: "center", color: p.acento }}>{quienes.length}</Titulo>
      <View style={{ flex: 1 }}><Texto fuerte>{a ? nombreDe(v, a) : "Nadie"}</Texto><Chico>{juntar(quienes.map(n => nombreDe(v, n)))}</Chico></View>
    </View>
  ))}</View>;
}

/** Lo que ya pasó, para discutir con datos */
function Cronica({ vista: v }: { vista: Vista }) {
  if (!v.cronica.length) return null;
  return (
    <Panel titulo="Lo que pasó hasta ahora" abierto={false}>
      {v.cronica.map((h, i) => <Renglon key={i}>{contar(v, h)}</Renglon>)}
    </Panel>
  );
}
function contar(v: Vista, h: Hecho): string {
  const n = (x: number) => nombreDe(v, x);
  switch (h.que) {
    case "noche": return `Noche ${h.r}: ${h.muertos.length ? `${h.muertos.length > 1 ? "murieron" : "murió"} ${juntar(h.muertos.map(n))}.` : "no murió nadie."}`;
    case "voto": return `Día ${h.r}: ${h.n ? `echaron a ${n(h.n)}` : h.empate ? "empate, no se fue nadie" : "no se fue nadie"}. ${h.votos.map(([de, a]) => `${n(de)} votó ${a ? `a ${n(a)}` : "nadie"}`).join("; ")}${h.votos.length ? "." : ""}`;
    case "tiro": return h.n ? `${n(h.de)} le disparó a ${n(h.n)}.` : `${n(h.de)} no disparó.`;
    case "salio": return `${n(h.n)} se fue de la partida.`;
  }
}

/** El menú de la sala. El anfitrión, además, la maneja. */
function Opciones({ sala, vista: v, alCerrar }: { sala: Conexion; vista: Vista; alCerrar: () => void }) {
  const [paso, setPaso] = useState<"menu" | "reglas" | "sacar" | "pasar" | "salir" | "terminar" | "cerrar">("menu");
  const mando = v.sala.anfitrion === v.yo.n;
  const jugando = v.sala.fase !== "espera" && v.sala.fase !== "final";
  const otros = v.jugadores.filter(j => j.esta && j.n !== v.yo.n);
  const y = (que: () => unknown) => () => { alCerrar(); void que(); };
  if (paso === "reglas") return <Dialogo titulo="Cómo se juega" alCerrar={alCerrar}><ScrollView><Reglas /></ScrollView></Dialogo>;
  if (paso === "salir") return <Confirmar pregunta="¿Salir de la sala?" si="Salir" alCerrar={alCerrar} que={sala.salir}
    detalle={jugando && v.jugadores.find(j => j.n === v.yo.n)?.vivo ? "Tu personaje muere y la partida sigue sin vos." : "Podés volver a entrar con el mismo enlace."} />;
  if (paso === "terminar") return <Confirmar pregunta="¿Terminar la partida?" detalle="Se muestran las cartas de todos y esta partida no cuenta." si="Terminar" alCerrar={alCerrar} que={() => sala.manejar("terminar")} />;
  if (paso === "cerrar") return <Confirmar pregunta="¿Cerrar la sala?" detalle="Salen todos y el enlace deja de servir." si="Cerrar" alCerrar={alCerrar} que={() => sala.manejar("cerrar")} />;
  if (paso === "sacar" || paso === "pasar") return (
    <Dialogo titulo={paso === "sacar" ? "¿A quién sacás?" : "¿Quién maneja la sala?"} alCerrar={alCerrar}>
      <Chico>{paso === "sacar" ? "No va a poder volver. El código de la sala cambia; quienes están adentro no se enteran." : "Vas a dejar de manejarla vos."}</Chico>
      <ScrollView>{otros.map(j => <BotonTexto key={j.n} texto={`${j.nombre}${j.conectado ? "" : " (sin señal)"}`} alTocar={y(() => sala.manejar(paso, j.n))} />)}</ScrollView>
    </Dialogo>
  );
  return (
    <Dialogo titulo="Opciones" alCerrar={alCerrar}>
      <ScrollView>
        {!mando && <Chico style={{ paddingHorizontal: 12 }}>{`La sala la maneja ${nombreDe(v, v.sala.anfitrion)}.`}</Chico>}
        <BotonTexto texto="Cómo se juega" alTocar={() => setPaso("reglas")} />
        {mando && jugando && <BotonTexto texto={v.sala.resta === null ? "Pausar" : "Seguir jugando"} alTocar={y(() => sala.manejar(v.sala.resta === null ? "pausar" : "seguir"))} />}
        {mando && otros.length > 0 && <BotonTexto texto="Sacar a alguien" alTocar={() => setPaso("sacar")} />}
        {mando && otros.length > 0 && <BotonTexto texto="Que la maneje otra persona" alTocar={() => setPaso("pasar")} />}
        {mando && jugando && <BotonTexto texto="Terminar la partida" color={p.mal} alTocar={() => setPaso("terminar")} />}
        {mando && !jugando && <BotonTexto texto="Cerrar la sala" color={p.mal} alTocar={() => setPaso("cerrar")} />}
        <BotonTexto texto="Salir de la sala" color={p.mal} alTocar={() => setPaso("salir")} />
      </ScrollView>
    </Dialogo>
  );
}

const e = StyleSheet.create({
  arriba: { position: "absolute", left: 0, right: 90, flexDirection: "row", alignItems: "flex-start" },
  cortado: { backgroundColor: "#7A2F2F", paddingHorizontal: 16, paddingVertical: 8 },
  cuerpo: { padding: 16, gap: 14 },
  abajo: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 10 },
  votos: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: p.panel, borderRadius: 12, padding: 12 }
});
