import { useEffect, useState } from "react";

/* Igual que telefono.ts, para la web. */

const leer = () => location.hash.match(/^#lobo=([0-9a-z]{3,20})$/i)?.[1].toUpperCase() ?? "";

export function useEnlaceLobo(): string {
  const [codigo, setCodigo] = useState(leer);
  useEffect(() => {
    const mirar = () => setCodigo(leer());
    addEventListener("hashchange", mirar);
    return () => removeEventListener("hashchange", mirar);
  }, []);
  return codigo;
}
export function soltarEnlace() {
  if (!leer()) return;
  history.replaceState(history.state, "", location.pathname);
  dispatchEvent(new Event("hashchange"));   // replaceState no avisa
}
export const direccionWeb = () => location.origin;

export function usePantallaEncendida(encendida: boolean) {
  useEffect(() => {
    if (!encendida) return;
    let traba: WakeLockSentinel | null = null, sigue = true;
    // El navegador la suelta cada vez que la página se oculta: hay que pedirla de nuevo al volver
    const pedir = async () => {
      if (document.visibilityState !== "visible") return;
      try { traba = await navigator.wakeLock.request("screen"); if (!sigue) void traba.release(); } catch { /* sin batería, o un navegador que no sabe */ }
    };
    const quieto = (e: Event) => e.preventDefault();   // si no, al mantener apretado sale el menú del navegador
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    document.addEventListener("contextmenu", quieto);
    return () => {
      sigue = false; void traba?.release();
      document.removeEventListener("visibilitychange", pedir);
      document.removeEventListener("contextmenu", quieto);
    };
  }, [encendida]);
}
