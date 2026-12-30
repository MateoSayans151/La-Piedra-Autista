import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Texto } from "../../componentes/basicos";
import { vibrar } from "./ayudas";
import { Partida, type Manejo } from "./Partida";
import { COLORES, PiedraIcono } from "./piedras";
import { ZonaToque, useTeclas, type Toque, ahora } from "./toque";

const RONDAS = 5;
const PEOR = 1000;         // lo que cuenta una ronda perdida, y lo máximo que se espera
const HUMANO = 100;        // nadie reacciona más rápido: es que adivinó
const ESPERA = [1600, 4200];   // la base controla que no sea menos de 1500
const MOSTRAR = 1100;

/** "espera" = todavía no · "ya" = ¡tocá! · "vista" = cómo salió la ronda */
type Momento = "espera" | "ya" | "vista";

export const Reflejos = () => <Partida juego="reflejos">{m => <Juego {...m} />}</Partida>;

function Juego({ corriendo, terminar }: Manejo) {
  const [tiempos, setTiempos] = useState<number[]>([]);
  const [momento, setMomento] = useState<Momento>("espera");
  const [temprano, setTemprano] = useState(false);
  const desde = useRef<number | null>(null);   // cuándo se vio el amarillo
  const cerrada = useRef(false);               // esta ronda ya tiene su tiempo

  // Cada momento dura un rato y pasa al que sigue. Al pausar, la ronda empieza de nuevo
  useEffect(() => {
    if (!corriendo) { if (momento === "ya") setMomento("espera"); return; }
    const [ms, seguir] = momento === "espera" ? [ESPERA[0] + Math.random() * (ESPERA[1] - ESPERA[0]), () => setMomento("ya")] as const
      : momento === "ya" ? [PEOR + 60, () => anotar(PEOR, false)] as const
      : [MOSTRAR, () => { if (tiempos.length === RONDAS) terminar(Math.round(tiempos.reduce((a, b) => a + b) / RONDAS), tiempos); else setMomento("espera"); }] as const;
    if (momento !== "vista") cerrada.current = false;
    const reloj = setTimeout(seguir, ms);
    return () => clearTimeout(reloj);
  }, [corriendo, momento, tiempos.length]);

  // El reloj arranca con el cuadro que muestra el amarillo, no cuando el código lo pide
  useLayoutEffect(() => {
    desde.current = null;
    if (momento !== "ya") return;
    const pedido = requestAnimationFrame(() => { desde.current = ahora(); });
    return () => cancelAnimationFrame(pedido);
  }, [momento]);

  const anotar = (ms: number, antes: boolean) => {
    if (cerrada.current) return;
    cerrada.current = true;
    vibrar(antes ? 80 : 15);
    setTemprano(antes);
    setTiempos(t => [...t, ms]);
    setMomento("vista");
  };
  const tocar = (t: number) => {
    if (!corriendo || momento === "vista") return;
    const ms = desde.current === null ? 0 : Math.round(t - desde.current);
    if (ms < HUMANO) anotar(PEOR, true); else anotar(Math.min(ms, PEOR), false);
  };
  useTeclas(t => { if (!corriendo || (t !== " " && t !== "Enter")) return false; tocar(ahora()); return true; });

  const ultimo = tiempos.at(-1), ya = momento === "ya";
  const texto = ya ? "¡Tocá!" : momento === "espera" ? corriendo ? "Esperá…" : " " : temprano ? "¡Antes de tiempo!" : ultimo === PEOR ? "Muy tarde" : `${ultimo} ms`;
  const color = ya ? COLORES.negro : "#FFFFFF";
  return (
    <ZonaToque nombre="Tocá cuando se ponga amarilla" alBajar={(t: Toque) => tocar(t.t)} style={[e.zona, { backgroundColor: ya ? COLORES.amarillo : "#6B6045" }]}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 18 }} pointerEvents="none">
        <PiedraIcono ancho={150} />
        <Texto style={e.texto} color={color}>{texto}</Texto>
        <Texto color={color}>{momento === "vista" && ultimo === PEOR ? "Esta ronda cuenta 1000 ms" : `Ronda ${Math.min(tiempos.length + (momento === "vista" ? 0 : 1), RONDAS)} de ${RONDAS}`}</Texto>
      </View>
      <View style={e.rondas} pointerEvents="none">
        {Array.from({ length: RONDAS }, (_, i) => (
          <View key={i} style={[e.ronda, { borderColor: ya ? COLORES.negro : "#A99A6E" }]}><Texto letra="boton" color={color}>{tiempos[i] ?? "–"}</Texto></View>
        ))}
      </View>
    </ZonaToque>
  );
}

const e = StyleSheet.create({
  zona: { flex: 1 },
  texto: { fontSize: 40, lineHeight: 50, fontWeight: "800", fontVariant: ["tabular-nums"] },
  rondas: { flexDirection: "row", gap: 8, padding: 16 },
  ronda: { flex: 1, height: 44, borderRadius: 10, borderWidth: 2, alignItems: "center", justifyContent: "center" }
});
