import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, Vibration } from "react-native";

/* Lo que comparten los juegos. */

export const useNativeDriver = Platform.OS !== "web";   // el navegador no lo tiene

export const limitar = (x: number, minimo: number, maximo: number) => Math.min(maximo, Math.max(minimo, x));

/** Vibración cortita. En iPhone no hay. */
export function vibrar(ms: number) {
  try { Vibration.vibrate(ms); } catch { /* sin vibración se juega igual */ }
}

/** Si la persona pidió menos movimiento en su celular. */
export function useQuieto(): boolean {
  const [quieto, setQuieto] = useState(false);
  useEffect(() => {
    let sigue = true;
    AccessibilityInfo.isReduceMotionEnabled().then(q => { if (sigue) setQuieto(q); }).catch(() => {});
    const oyente = AccessibilityInfo.addEventListener("reduceMotionChanged", setQuieto);
    return () => { sigue = false; oyente?.remove(); };
  }, []);
  return quieto;
}

/** Llama en cada cuadro con los milisegundos que pasaron. Si el celular se trabó, el salto se recorta: nadie pierde por eso. */
export function useCuadros(corriendo: boolean, cadaCuadro: (ms: number) => void) {
  const hacer = useRef(cadaCuadro);
  hacer.current = cadaCuadro;
  useEffect(() => {
    if (!corriendo) return;
    let antes: number | null = null;
    let pedido = requestAnimationFrame(function cuadro(t) {
      pedido = requestAnimationFrame(cuadro);
      if (antes !== null) hacer.current(Math.min(t - antes, 100));
      antes = t;
    });
    return () => cancelAnimationFrame(pedido);
  }, [corriendo]);
}
