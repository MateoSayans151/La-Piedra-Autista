import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Boton, BotonBorde, Chico, Subtitulo, Texto } from "../../componentes/basicos";
import { Esperando } from "../../componentes/carga";
import { Icono } from "../../componentes/iconos";
import { actualizar, fallo, volver } from "../../estado";
import { SinConexion, rpc } from "../../nube";
import { usePaleta } from "../../tema";
import type { EstadoTrivia, PreguntaTrivia, RespuestaTrivia } from "../../tipos/arcade";
import { useNativeDriver, vibrar } from "./ayudas";
import { ComoQuede, Presentacion, useTabla } from "./Partida";
import { COLORES } from "./piedras";
import { useTeclas } from "./toque";

/**
 * La trivia del día. Las preguntas llegan de a una y la correcta viene recién con la respuesta; el tiempo lo mide la base.
 * Por eso no se puede pausar: si se sale por la mitad, al volver sigue donde estaba, con el reloj corriendo.
 */
const LIMITE = 15000;
const TOTAL = 5;

export function Trivia() {
  const p = usePaleta();
  const tabla = useTabla("trivia");
  const [estado, setEstado] = useState<EstadoTrivia | null>(null);
  const [error, setError] = useState(false);
  const [actual, setActual] = useState<(PreguntaTrivia & { vence: number }) | null>(null);
  const [hecha, setHecha] = useState<RespuestaTrivia | null>(null);   // la que se acaba de contestar
  const [elegida, setElegida] = useState<string | null>(null);
  const [sinInternet, setSinInternet] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const montada = useRef(true);
  const contestando = useRef(false);
  useEffect(() => { montada.current = true; return () => { montada.current = false; }; }, []);

  const cargar = async () => {
    setError(false);
    try { const e = await rpc<EstadoTrivia>("arcade_trivia"); if (montada.current) setEstado(e); }
    catch (e) { if (montada.current) setError(true); void fallo("arcade", e); }
  };
  useEffect(() => { void cargar(); }, []);

  const seguir = async () => {
    if (ocupado) return;
    setOcupado(true);
    try {
      const q = await rpc<PreguntaTrivia>("arcade_trivia_seguir");
      if (!montada.current) return;
      contestando.current = false;
      setHecha(null); setElegida(null);
      setActual({ ...q, vence: Date.now() + q.queda });
    } catch (e) { void fallo("arcade", e); }
    if (montada.current) setOcupado(false);
  };

  const contestar = async (opcion: number | null) => {
    if (!actual || contestando.current) return;
    contestando.current = true;
    setElegida(opcion === null ? null : actual.opciones[opcion]);
    while (montada.current) {
      try {
        const r = await rpc<RespuestaTrivia>("arcade_trivia_contestar", { p_dia: actual.dia, p_orden: actual.orden, p_opcion: opcion === null ? null : opcion + 1 });
        if (!montada.current) return;
        vibrar(r.puntos > 0 ? 25 : 70);
        setSinInternet(false);
        setHecha(r);
        setEstado(e => e && { ...e, empezada: true, hechas: [...e.hechas.filter(h => h.orden !== r.orden), r] });
        if (r.orden === TOTAL) actualizar();
        return;
      } catch (e) {
        if (!(e instanceof SinConexion)) { void fallo("arcade", e); setActual(null); void cargar(); return; }
        setSinInternet(true);   // se insiste solo: mandarla dos veces no cambia nada
        await new Promise(r => setTimeout(r, 1500));
      }
    }
  };

  // Se acabó el tiempo. También sirve si la app estuvo en segundo plano
  useEffect(() => {
    if (!actual || hecha) return;
    const reloj = setTimeout(() => void contestar(null), Math.max(0, actual.vence - Date.now()));
    return () => clearTimeout(reloj);
  }, [actual, hecha]);
  useTeclas(t => {
    if (!actual) return false;
    if (hecha) { if (t !== "Enter" && t !== " ") return false; siguiente(); return true; }
    if (!["1", "2", "3", "4"].includes(t)) return false;
    void contestar(Number(t) - 1);
    return true;
  });
  const siguiente = () => { if (hecha?.orden === TOTAL) setActual(null); else void seguir(); };

  if (!estado) return error ? <View style={e.centro}><Texto>No se pudo abrir la trivia.</Texto><Boton texto="Probar de nuevo" alTocar={() => void cargar()} /></View> : <Esperando />;

  const { hechas } = estado;
  if (!actual) {
    if (hechas.length === TOTAL) return <Repaso hechas={hechas} tabla={tabla} />;
    return (
      <Presentacion juego="trivia" tabla={tabla} boton={<Boton ancho apagado={ocupado} texto={estado.empezada ? `Seguir (vas ${hechas.length} de ${TOTAL})` : "Empezar"} alTocar={() => void seguir()} />}>
        <Chico>El reloj no se frena aunque salgas de la app o se corte internet. En la semana se suman los puntos de todos los días.</Chico>
      </Presentacion>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Texto fuerte color={p.acento}>{actual.tema}</Texto><Texto color={p.gris}>{`${actual.orden} de ${TOTAL}`}</Texto>
      </View>
      <Reloj key={actual.orden} vence={actual.vence} parado={!!hecha || elegida !== null} />
      <Texto letra="grande" style={{ marginVertical: 10 }}>{actual.pregunta}</Texto>
      {actual.opciones.map((o, i) => <Respuesta key={o} texto={o} numero={i + 1} elegida={elegida === o} hecha={hecha} alTocar={() => void contestar(i)} />)}
      <View style={{ minHeight: 60, justifyContent: "center" }} accessibilityLiveRegion="polite">
        {sinInternet && <Texto color={p.mal}>Sin conexión. Mandando tu respuesta…</Texto>}
        {hecha && <Texto letra="titulo" color={hecha.puntos ? p.bien : p.mal}>{hecha.puntos ? `¡Bien! +${hecha.puntos}` : hecha.elegida === null ? "Se acabó el tiempo" : "No era esa"}</Texto>}
      </View>
      {hecha && <Boton ancho apagado={ocupado} texto={hecha.orden === TOTAL ? "Ver cómo me fue" : "Siguiente"} alTocar={siguiente} />}
    </ScrollView>
  );
}

/** La barra que se acorta. Es solo un dibujo: el tiempo que vale es el de la base. */
function Reloj({ vence, parado }: { vence: number; parado: boolean }) {
  const p = usePaleta();
  const [t] = useState(() => new Animated.Value(Math.max(0, vence - Date.now()) / LIMITE));
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    if (parado) { t.stopAnimation(); return; }
    Animated.timing(t, { toValue: 0, duration: Math.max(0, vence - Date.now()), easing: Easing.linear, useNativeDriver }).start();
    return () => t.stopAnimation();
  }, [parado]);
  return (
    <View style={[e.reloj, { backgroundColor: p.panelAlto }]} onLayout={x => setAncho(x.nativeEvent.layout.width)} accessibilityLabel="Tiempo">
      <Animated.View style={{ height: 10, borderRadius: 5, backgroundColor: p.fuerte, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] }) }] }} />
    </View>
  );
}

function Respuesta({ texto, numero, elegida, hecha, alTocar }: { texto: string; numero: number; elegida: boolean; hecha: RespuestaTrivia | null; alTocar: () => void }) {
  const p = usePaleta();
  const era = hecha?.correcta === texto, mal = hecha && elegida && !era;
  return (
    <Pressable onPress={alTocar} disabled={!!hecha} accessibilityRole="button" android_ripple={{ color: p.linea }}
      style={[e.opcion, { backgroundColor: era ? "#DDEFD9" : mal ? "#F9DEDC" : elegida ? COLORES.arenaOscura : p.panel, borderColor: era ? p.bien : mal ? p.mal : elegida ? p.acento : p.panel }]}>
      <Texto fuerte color={p.gris} style={{ width: 20 }}>{numero}</Texto>
      <Texto style={{ flex: 1 }}>{texto}</Texto>
      {era && <Icono nombre="tilde" color={p.bien} />}{mal && <Icono nombre="cerrar" color={p.mal} />}
    </Pressable>
  );
}

/** Cómo salió la de hoy, con las correctas. */
function Repaso({ hechas, tabla }: { hechas: RespuestaTrivia[]; tabla: ReturnType<typeof useTabla> }) {
  const p = usePaleta();
  const total = hechas.reduce((a, h) => a + h.puntos, 0), bien = hechas.filter(h => h.puntos > 0).length;
  const resultado = hechas.find(h => h.resultado)?.resultado;
  return (
    <Presentacion juego="trivia" tabla={tabla}>
      <View style={{ gap: 2 }}>
        <Texto style={{ fontSize: 40, lineHeight: 48, fontWeight: "800" }}>{total === 1 ? "1 punto" : `${total} puntos`}</Texto>
        <Texto>{`Acertaste ${bien} de ${TOTAL}. Mañana hay otra.`}</Texto>
        {resultado && <ComoQuede juego="trivia" r={resultado} />}
      </View>
      <BotonBorde ancho texto="Volver al Arcade" alTocar={volver} />
      <Subtitulo>Las de hoy</Subtitulo>
      {[...hechas].sort((a, b) => a.orden - b.orden).map(h => (
        <View key={h.orden} style={{ flexDirection: "row", gap: 10 }}>
          <Icono nombre={h.puntos ? "tilde" : "cerrar"} color={h.puntos ? p.bien : p.mal} />
          <View style={{ flex: 1 }}>
            <Texto>{h.pregunta}</Texto><Texto fuerte>{h.correcta}</Texto>
            <Chico>{h.puntos ? `+${h.puntos}` : h.elegida ? `Pusiste: ${h.elegida}` : "No llegaste a contestar"}</Chico>
          </View>
        </View>
      ))}
    </Presentacion>
  );
}

const e = StyleSheet.create({
  centro: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  reloj: { height: 10, borderRadius: 5, overflow: "hidden" },
  opcion: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, borderRadius: 12, borderWidth: 2, paddingHorizontal: 14, paddingVertical: 8, overflow: "hidden" }
});
