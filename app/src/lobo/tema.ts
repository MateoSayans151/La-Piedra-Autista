import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import type { Paleta } from "../tema";
import type { Fase } from "./tipos";

/** Los colores del Hombre Lobo: el amarillo de La Piedra es la luna. `oscura` queda en false porque en la app eso trae la letra de D&D. */
export const paletaLobo: Paleta = {
  fondo: "#10142A", barra: "#10142A", panel: "#1B2142", panelAlto: "#28305A",
  texto: "#F3F0E6", gris: "#A9AECB", fuerte: "#FFC91F", sobreFuerte: "#1E1B12",
  acento: "#FFD75E", elegido: "#FFC91F", sobreElegido: "#1E1B12",
  bien: "#8ED6A3", talvez: "#9CC3E0", mal: "#FF9680", linea: "#465089", oscura: false
};

/** El cielo de cada momento: arriba, los cerros de atrás, los de adelante y el astro. */
export type Cielo = { cielo: string; lejos: string; cerca: string; astro: string; sol: boolean };
const NOCHE: Cielo = { cielo: "#1A2150", lejos: "#141A3E", cerca: "#10142A", astro: "#FFC91F", sol: false };
const ALBA: Cielo = { cielo: "#7A3F63", lejos: "#4A2A55", cerca: "#10142A", astro: "#FFB27A", sol: true };
const DIA: Cielo = { cielo: "#3F6C9C", lejos: "#2B4775", cerca: "#10142A", astro: "#FFE08A", sol: true };
const TARDE: Cielo = { cielo: "#A6502F", lejos: "#5E2F3E", cerca: "#10142A", astro: "#FFC91F", sol: true };
export const cieloDe = (fase: Fase): Cielo => fase === "amanecer" ? ALBA : fase === "debate" ? DIA : ["votacion", "resultado", "cazador", "tiro"].includes(fase) ? TARDE : NOCHE;

export const nativo = Platform.OS !== "web";   // el navegador no tiene el animador nativo

/** Si la persona pidió menos movimiento en su celular. Hasta averiguarlo, se supone que sí. */
export function useReducir(): boolean {
  const [reducir, setReducir] = useState(true);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReducir).catch(() => {});
    const s = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducir);
    return () => s.remove();
  }, []);
  return reducir;
}
