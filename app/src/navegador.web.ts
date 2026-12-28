import { useEffect, useRef, useState } from "react";
import type { Paleta } from "./tema";

/* Lo propio del navegador. Cada cosa está explicada en navegador.ts, que es lo que ve la app de Android. */

const agente = navigator.userAgent;
// El iPad se presenta como una Mac, pero ninguna Mac tiene pantalla táctil
export const esIphone = /iPhone|iPad|iPod/.test(agente) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalada = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export const enSafariDeIphone = esIphone && !instalada;
export const enNavegadorDeAndroid = /Android/.test(agente) && !instalada;

/* ---------- La invitación ---------- */

const leerInvitacion = () => location.hash.match(/^#i=([0-9a-z]+)/i)?.[1] ?? "";

export function useInvitacion(): string {
  const [invitacion, setInvitacion] = useState(leerInvitacion);
  useEffect(() => {
    const mirar = () => setInvitacion(leerInvitacion());   // abrieron otro enlace con la página ya abierta
    addEventListener("hashchange", mirar);
    return () => removeEventListener("hashchange", mirar);
  }, []);
  return invitacion;
}
export function olvidarInvitacion() { if (leerInvitacion()) history.replaceState(history.state, "", location.pathname); }
export const direccionActual = () => location.href;

export async function copiar(texto: string) {
  try { await navigator.clipboard.writeText(texto); return true; } catch { return false; }
}

/* ---------- Atrás ---------- */

const nivelDe = (estado: unknown) => (estado as { nivel?: number } | null)?.nivel ?? 0;

/**
 * El historial del navegador copia a la app: una entrada por cada nivel que se puede volver.
 * Si la persona vuelve con el navegador, cierra pantallas; si cierra una pantalla, retrocede el historial.
 */
export function useHistorial(nivel: number, atras: () => boolean) {
  const puesto = useRef(nivelDe(history.state));   // al recargar puede quedar más adelante que la app: el primer efecto lo acomoda

  useEffect(() => {
    if (nivel < puesto.current) history.go(nivel - puesto.current);
    for (let n = puesto.current + 1; n <= nivel; n++) history.pushState({ nivel: n }, "");
    puesto.current = nivel;
  }, [nivel]);

  useEffect(() => {
    const alMoverse = (e: PopStateEvent) => {
      const destino = nivelDe(e.state);
      if (destino > puesto.current) return history.go(puesto.current - destino);   // «adelante»: esa pantalla ya se cerró
      const pasos = puesto.current - destino;
      puesto.current = destino;
      for (let i = 0; i < pasos; i++) atras();
    };
    addEventListener("popstate", alMoverse);
    return () => removeEventListener("popstate", alMoverse);
  }, [atras]);
}

/* ---------- Pantalla ---------- */

export function useMarco(paleta: Paleta) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paleta.barra);
    document.documentElement.style.setProperty("--fondo", paleta.fondo);
    document.documentElement.style.setProperty("--costados", paleta.panelAlto);
  }, [paleta]);

  // En iPhone el teclado tapa la página en vez de achicarla: se la achica acá, así lo que se escribe queda a la vista
  useEffect(() => {
    const vista = window.visualViewport, raiz = document.getElementById("root");
    if (!vista || !raiz) return;
    const acomodar = () => {
      const teclado = vista.scale === 1 && innerHeight - vista.height > 100;
      raiz.style.height = teclado ? `${vista.height}px` : "";
      if (!teclado) return;
      scrollTo(0, 0);
      document.activeElement?.scrollIntoView({ block: "nearest" });
    };
    vista.addEventListener("resize", acomodar);
    return () => vista.removeEventListener("resize", acomodar);
  }, []);
}

export function alCambiarEnOtraPestana(clave: string, hacer: () => void) {
  addEventListener("storage", e => { if (e.key === clave) hacer(); });
}
