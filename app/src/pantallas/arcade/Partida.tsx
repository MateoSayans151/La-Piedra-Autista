import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Boton, BotonBorde, Chico, Subtitulo, Texto } from "../../componentes/basicos";
import { useCarga } from "../../componentes/carga";
import { cambiar, fallo, verEstado, volver } from "../../estado";
import { ErrorNube, SinConexion, rpc } from "../../nube";
import { usePaleta } from "../../tema";
import type { InicioArcade, JuegoArcade, JuegoPartida, PuestoJuego, ResultadoArcade } from "../../tipos/arcade";
import { useQuieto, vibrar } from "./ayudas";
import { Dibujo, JUEGOS } from "./juegos";
import { alAnotar, anotar } from "./pendientes";
import { COLORES } from "./piedras";
import { useTeclas } from "./toque";

/**
 * Todo lo que un juego tiene alrededor: instrucciones, cuenta para empezar, pausa, final, tabla y anotar el puntaje.
 * El juego solo mira `corriendo` y, al perder, llama a `terminar`. Con cada partida se arma de nuevo desde cero.
 */
export type Manejo = { corriendo: boolean; quieto: boolean; mejor: number | null; terminar: (puntaje: number, detalle?: number[]) => void };

type Fase = "inicio" | "cuenta" | "jugando" | "pausa" | "fin" | "sinConexion";
type Final = { puntaje: number; como: "enviando" | "pendiente" | "practica" | "rechazado"; motivo?: string } | { puntaje: number; como: "anotado"; r: ResultadoArcade };

const CUENTA = 1100, VUELTA = 800;   // milésimas para acomodarse antes de empezar y al volver de una pausa
export const conTeclado = Platform.OS === "web" && matchMedia("(hover: hover)").matches;
const esperar = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** La tabla de la semana de un juego. */
export function useTabla(juego: JuegoArcade): PuestoJuego[] {
  return useCarga<InicioArcade>("arcade_inicio").valor?.juegos[juego] ?? [];
}

export function Partida({ juego, children }: { juego: JuegoPartida; children: (m: Manejo) => ReactNode }) {
  const [fase, setFase] = useState<Fase>("inicio");
  const [numero, setNumero] = useState(0);
  const [final, setFinal] = useState<Final | null>(null);
  const quieto = useQuieto();
  const tabla = useTabla(juego);
  const ahora = useRef<Fase>("inicio");              // la fase de verdad, sin esperar a que se redibuje
  const partida = useRef<string | null>(null);       // la de la base (null = práctica, no se anota)
  const lista = useRef(false);                       // ya se puede jugar: la base contestó
  const vuelta = useRef(0);                          // cambia para olvidarse de lo que quedó esperando
  const terminada = useRef(0);
  const poner = (f: Fase) => { ahora.current = f; setFase(f); };
  useEffect(() => () => { vuelta.current++; }, []);

  const empezar = async (practica = false) => {
    if (ahora.current === "cuenta" || ahora.current === "jugando" || ahora.current === "pausa") return;
    const esta = ++vuelta.current;
    lista.current = false;
    poner("cuenta"); setNumero(n => n + 1); setFinal(null);
    try {
      const [id] = await Promise.all([practica ? null : rpc<string>("arcade_empezar", { p_juego: juego }), esperar(CUENTA)]);
      if (esta !== vuelta.current) return;
      partida.current = id;
      lista.current = true;
      if (verFase() === "cuenta") poner("jugando");
    } catch (e) {
      if (esta !== vuelta.current) return;
      if (e instanceof SinConexion) poner("sinConexion"); else { poner("inicio"); void fallo("arcade", e); }
    }
  };
  const verFase = () => ahora.current;
  const pausar = () => { if (ahora.current === "jugando" || ahora.current === "cuenta") poner("pausa"); };
  const seguir = async () => {
    if (ahora.current !== "pausa") return;
    poner("cuenta");
    await esperar(VUELTA);
    if (verFase() === "cuenta" && lista.current) poner("jugando");
  };
  const terminar = (puntaje: number, detalle?: number[]) => {
    if (ahora.current !== "jugando" && ahora.current !== "pausa") return;
    terminada.current = Date.now();
    poner("fin");
    vibrar(60);
    const id = partida.current;
    partida.current = null;
    if (!id) return setFinal({ puntaje, como: "practica" });
    setFinal({ puntaje, como: "enviando" });
    const esta = vuelta.current;
    const dejar = alAnotar((cual, r) => {
      if (cual !== id) return;
      dejar();
      if (esta === vuelta.current) setFinal(r instanceof ErrorNube ? { puntaje, como: "rechazado", motivo: r.message } : { puntaje, como: "anotado", r });
    });
    void anotar({ partida: id, puntaje, detalle: detalle ?? null }).then(ya => {
      if (!ya && esta === vuelta.current) setFinal(f => f?.como === "enviando" ? { puntaje, como: "pendiente" } : f);
    });
  };

  // Una llamada o cambiar de app no hace perder la partida
  useEffect(() => { const o = AppState.addEventListener("change", s => { if (s !== "active") pausar(); }); return () => o.remove(); }, []);
  // El primer «atrás» pausa y el segundo sale: así un deslizamiento sin querer no tira la partida. Se anota igual que una ventanita
  const enJuego = fase === "cuenta" || fase === "jugando";
  useEffect(() => {
    if (!enJuego) return;
    cambiar({ dialogos: [...verEstado().dialogos, pausar] });
    return () => cambiar({ dialogos: verEstado().dialogos.filter(d => d !== pausar) });
  }, [enJuego]);
  useTeclas(t => {
    if (t === "Escape" || t === "p") { pausar(); return enJuego; }
    if (t !== " " && t !== "Enter") return false;
    if (fase === "pausa") void seguir();
    else if (fase === "inicio" || fase === "sinConexion" || (fase === "fin" && Date.now() - terminada.current > 700)) void empezar();
    return true;
  });

  if (numero === 0) return <Presentacion juego={juego} tabla={tabla} boton={<Boton ancho texto="Jugar" alTocar={() => void empezar()} />} />;
  const mejor = tabla.find(x => x.yo)?.puntaje ?? null;
  return (
    <View style={{ flex: 1 }}>
      <View key={numero} style={{ flex: 1 }}>{children({ corriendo: fase === "jugando", quieto, mejor, terminar })}</View>
      {fase === "cuenta" && <View style={[StyleSheet.absoluteFill, e.centro]} pointerEvents="none"><View style={e.cartel}><Texto letra="titulo" color={COLORES.negro}>¿Listos?</Texto></View></View>}
      {fase === "pausa" && (
        <Panel>
          <Texto letra="grande">En pausa</Texto>
          <Boton ancho texto="Seguir" alTocar={() => void seguir()} />
          <BotonBorde ancho texto="Salir sin anotar" alTocar={volver} />
        </Panel>
      )}
      {fase === "sinConexion" && (
        <Panel>
          <Texto letra="grande">No hay conexión</Texto>
          <Texto>Para que el puntaje cuente hace falta internet al empezar. Igual podés practicar.</Texto>
          <Boton ancho texto="Probar de nuevo" alTocar={() => void empezar()} />
          <BotonBorde ancho texto="Practicar sin anotar" alTocar={() => void empezar(true)} />
        </Panel>
      )}
      {fase === "fin" && final && (
        <Panel>
          <Resumen juego={juego} final={final} />
          <TrasUnMomento>
            <Boton ancho texto="Jugar de nuevo" alTocar={() => void empezar(final.como === "practica")} />
            <BotonBorde ancho texto="Volver al Arcade" alTocar={volver} />
          </TrasUnMomento>
        </Panel>
      )}
    </View>
  );
}

/** Botones que al principio no responden: quien venía tocando rápido y perdió saldría sin ver cuánto hizo. */
function TrasUnMomento({ children }: { children: ReactNode }) {
  const [listo, setListo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setListo(true), 700); return () => clearTimeout(t); }, []);
  return <View style={{ gap: 12, opacity: listo ? 1 : 0.5 }} pointerEvents={listo ? "auto" : "none"}>{children}</View>;
}

/** Lo primero que se ve de un juego: qué hay que hacer y cómo va la semana. */
export function Presentacion({ juego, tabla, boton, children }: { juego: JuegoArcade; tabla: PuestoJuego[]; boton?: ReactNode; children?: ReactNode }) {
  const { instrucciones, compu } = JUEGOS[juego];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={[e.dibujo, { backgroundColor: COLORES.arena }]}><View style={{ transform: [{ scale: 1.35 }] }}><Dibujo juego={juego} /></View></View>
      <View style={{ padding: 16, gap: 14 }}>
        <Texto>{instrucciones}</Texto>
        {!!compu && conTeclado && <Chico>{compu}</Chico>}
        {boton}
        {children}
        <Tabla juego={juego} tabla={tabla} />
      </View>
    </ScrollView>
  );
}

const A_LA_VISTA = 8;

export function Tabla({ juego, tabla }: { juego: JuegoArcade; tabla: PuestoJuego[] }) {
  const p = usePaleta();
  return (
    <View>
      <Subtitulo>Esta semana</Subtitulo>
      {tabla.length === 0 && <Texto color={p.gris}>Todavía no jugó nadie. El primer puesto está libre.</Texto>}
      {tabla.filter(x => x.puesto <= A_LA_VISTA || x.yo).map(x => (
        <View key={x.puesto} style={[e.fila, x.yo && { backgroundColor: COLORES.arena }]}>
          <Texto fuerte color={p.acento} style={e.puesto}>{x.puesto}.º</Texto>
          <Texto style={{ flex: 1 }} fuerte={x.yo} numberOfLines={1}>{x.yo ? "Vos" : x.nombre}</Texto>
          <Texto style={e.cifra}>{JUEGOS[juego].marca(x.puntaje)}</Texto>
        </View>
      ))}
    </View>
  );
}

/** Lo que está por encima del juego cuando no se juega. */
function Panel({ children }: { children: ReactNode }) {
  const p = usePaleta();
  return (
    <View style={[StyleSheet.absoluteFill, e.centro, { backgroundColor: "#1E1B1299", padding: 20 }]}>
      <View style={[e.panel, { backgroundColor: p.fondo }]} accessibilityLiveRegion="polite">{children}</View>
    </View>
  );
}

function Resumen({ juego, final: f }: { juego: JuegoPartida; final: Final }) {
  const p = usePaleta();
  const { marca } = JUEGOS[juego];
  return (
    <View style={{ gap: 4, marginBottom: 4 }}>
      <Chico>{f.como === "anotado" && f.r.record ? "Tu mejor marca de la semana" : juego === "reflejos" ? "Tu promedio" : "Hiciste"}</Chico>
      <Texto style={e.total}>{marca(f.puntaje)}</Texto>
      {f.como === "enviando" && <Texto color={p.gris}>Anotando…</Texto>}
      {f.como === "practica" && <Texto color={p.gris}>Fue una práctica: no se anotó.</Texto>}
      {f.como === "rechazado" && <Texto color={p.mal}>{`No se pudo anotar. ${f.motivo}`}</Texto>}
      {f.como === "pendiente" && <Texto>Se cortó internet. Tu puntaje quedó guardado en este dispositivo y se anota solo cuando vuelva.</Texto>}
      {f.como === "anotado" && <ComoQuede juego={juego} r={f.r} />}
    </View>
  );
}

/** «Vas primero», o a quién hay que alcanzar. */
export function ComoQuede({ juego, r }: { juego: JuegoArcade; r: ResultadoArcade }) {
  const { marca } = JUEGOS[juego];
  if (r.puesto === null || !r.primero) return <Texto>Con cero no se entra en la tabla. ¡Otra!</Texto>;
  return (
    <>
      {juego !== "trivia" && !r.record && r.mejor !== null && <Texto>{`Tu mejor de la semana sigue siendo ${marca(r.mejor)}.`}</Texto>}
      <Texto fuerte>{r.puesto === 1 ? "Vas primero en la semana." : `Vas ${r.puesto}.º de ${r.jugadores}. Primero está ${r.primero.nombre}, con ${marca(r.primero.puntaje)}.`}</Texto>
    </>
  );
}

/** Los números de arriba mientras se juega. */
export function Marcador({ valor, detalle, claro }: { valor: string; detalle: string; claro?: boolean }) {
  return (
    <View style={e.marcador} pointerEvents="none">
      <Texto style={[e.grande, claro && { color: "#FFFFFF" }]} accessibilityLiveRegion="polite">{valor}</Texto>
      <Chico color={claro ? "#FFFFFF" : undefined}>{detalle}</Chico>
    </View>
  );
}

const e = StyleSheet.create({
  centro: { alignItems: "center", justifyContent: "center" },
  cartel: { backgroundColor: COLORES.amarillo, borderRadius: 30, paddingHorizontal: 28, paddingVertical: 14 },
  panel: { width: "100%", maxWidth: 400, borderRadius: 24, padding: 22, gap: 12 },
  dibujo: { height: 150, alignItems: "center", justifyContent: "center" },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 10, borderRadius: 8 },
  puesto: { width: 36 },
  cifra: { fontVariant: ["tabular-nums"] },
  total: { fontSize: 44, lineHeight: 52, fontWeight: "800", fontVariant: ["tabular-nums"] },
  marcador: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, height: 56 },
  grande: { fontSize: 34, lineHeight: 42, fontWeight: "800", fontVariant: ["tabular-nums"] }
});
