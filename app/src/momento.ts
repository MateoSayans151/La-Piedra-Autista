import { useEffect, useState } from "react";
import { momento } from "./fechas";

/** Cuántas horas se muestra «En curso» una juntada: no tienen hora de fin. */
export const HORAS_EN_CURSO = 8;

type ConFecha = { fecha: string; cancelada: boolean };
export type Momento = "falta" | "en curso" | "ya fue";

export function momentoDe({ fecha }: { fecha: string }, ahora: number): Momento {
  const empieza = momento(fecha).getTime();
  return ahora < empieza ? "falta" : ahora < empieza + HORAS_EN_CURSO * 3600_000 ? "en curso" : "ya fue";
}
export const estaEnCurso = (j: ConFecha, ahora: number) => !j.cancelada && momentoDe(j, ahora) === "en curso";

/** La hora, que se actualiza sola: una juntada pasa a «En curso» aunque nadie toque la pantalla. */
export function useAhora(): number {
  const [ahora, setAhora] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 20_000); return () => clearInterval(t); }, []);
  return ahora;
}
