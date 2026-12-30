import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { anotarError } from "../errores";
import { avisar, fallo } from "../estado";
import { ErrorNube, SinConexion } from "../nube";
import { llamar, soyDelGrupo } from "./nube";
import type { Ajustes, Fase, Respuesta, Vista } from "./tipos";

/** Cada cuánto se pregunta, en milésimas. Más seguido cuando algo puede cambiar por lo que hace otro. */
const RITMO: Partial<Record<Fase, number>> = { espera: 2500, debate: 2500, final: 4000 };
const NORMAL = 1700;

export type Sala = ReturnType<typeof useSala>;

/**
 * La conexión con la sala: pregunta cada tanto mientras la pantalla está a la vista. Manda la huella de lo último que vio, así la base
 * contesta casi nada si no cambió. Todo lo que se hace devuelve la vista nueva, sin esperar a la próxima pregunta.
 */
export function useSala() {
  const [vista, setVista] = useState<Vista | null>(null);
  const [afuera, setAfuera] = useState<"nada" | "echado" | null>(null);
  const [cortado, setCortado] = useState(false);   // hace rato que no contesta
  const [elegida, setElegida] = useState<{ paso: number; n: number } | null>(null);   // lo que toqué, antes de que conteste la base
  const [enviando, setEnviando] = useState(0);
  const interno = useRef({ huella: null as string | null, vista: null as Vista | null, diferencia: 0, mejor: Infinity, pedido: 0, ultimo: 0, fallas: 0, reloj: undefined as ReturnType<typeof setTimeout> | undefined, vivo: true });

  const pedir = useCallback(async (funcion: string, args?: Record<string, unknown>): Promise<Respuesta> => {
    const i = interno.current, numero = ++i.pedido, salio = Date.now();
    const r = await llamar(funcion, args);
    if (!i.vivo) return r;
    const tardo = Date.now() - salio;
    if (r.t && tardo <= i.mejor * 1.5) { i.mejor = Math.min(i.mejor, tardo); i.diferencia = r.t - (salio + tardo / 2); }   // la hora de la base, con el pedido más rápido
    if (i.fallas) { i.fallas = 0; setCortado(false); }
    if (r.error || numero < i.ultimo) return r;   // una respuesta vieja que llegó tarde no pisa a la nueva
    i.ultimo = numero;
    if (r.afuera) { i.vista = null; i.huella = null; setVista(null); setAfuera(r.afuera); }
    else if (r.d) { i.vista = r.d; i.huella = r.v ?? null; setVista(r.d); setAfuera(null); }
    return r;
  }, []);

  const programar = useCallback((en?: number) => {
    const i = interno.current;
    clearTimeout(i.reloj);
    if (!i.vivo) return;
    const s = i.vista?.sala;
    let espera = en ?? (s?.resta != null ? 3000 : (s && RITMO[s.fase]) ?? NORMAL) + Math.random() * 300;
    // Si la fase termina antes, se pregunta justo cuando termina; no todos en el mismo instante
    if (en === undefined && s?.hasta) { const falta = s.hasta - i.diferencia - Date.now(); if (falta < espera) espera = Math.max(500, falta + 100 + Math.random() * 300); }
    i.reloj = setTimeout(async () => {
      if (AppState.currentState !== "active" || !i.vista) return;   // al volver se arranca de nuevo; afuera de una sala no hay nada que preguntar
      try { await pedir("lobo_estado", { p_v: i.huella }); programar(); }
      catch (e) {
        if (!(e instanceof SinConexion)) anotarError("lobo", e);
        if (++i.fallas >= 2) setCortado(true);
        programar(Math.min(8000, 1500 * i.fallas));
      }
    }, espera);
  }, [pedir]);

  const mirar = useCallback(async () => {
    try { await pedir("lobo_estado", { p_v: interno.current.huella }); }
    catch (e) { if (!interno.current.vista) { setAfuera("nada"); if (e instanceof ErrorNube || e instanceof SinConexion) avisar(e.message); } else interno.current.fallas++; }
    programar();
  }, [pedir, programar]);

  useEffect(() => {
    const i = interno.current;
    i.vivo = true;
    void mirar();
    const vuelta = AppState.addEventListener("change", s => { if (s === "active") void mirar(); });
    return () => { i.vivo = false; clearTimeout(i.reloj); vuelta.remove(); };
  }, [mirar]);

  /** Hace algo en la sala. Devuelve la respuesta, o null si falló (y ya lo avisó). */
  const hacer = useCallback(async (funcion: string, args?: Record<string, unknown>): Promise<Respuesta | null> => {
    setEnviando(n => n + 1);
    try {
      const r = await pedir(funcion, args);
      if (r.error) { avisar(r.error); return r; }
      programar();
      return r;
    } catch (e) {
      // Con un invitado no se usa `fallo`: borraría la sesión del grupo, que no tiene nada que ver
      if (soyDelGrupo()) await fallo("lobo", e); else avisar(e instanceof ErrorNube || e instanceof SinConexion ? e.message : "Algo salió mal. Probá de nuevo.");
      return null;
    } finally { setEnviando(n => n - 1); }
  }, [pedir, programar]);

  const acciones = useMemo(() => {
    const paso = () => interno.current.vista?.sala.paso ?? 0;
    return {
      crear: () => hacer("lobo_crear"),
      entrar: (codigo: string, apodo?: string) => hacer("lobo_entrar", { p_codigo: codigo, p_apodo: apodo ?? null }),
      elegir: async (n: number) => {
        setElegida({ paso: paso(), n });
        if (!await hacer("lobo_elegir", { p_paso: paso(), p_eleccion: n, p_listo: interno.current.vista?.yo.listo ?? false })) setElegida(null);
      },
      listo: (listo = true) => hacer("lobo_elegir", { p_paso: paso(), p_eleccion: null, p_listo: listo }),
      ajustar: (ajustes: Ajustes) => hacer("lobo_configurar", { p_ajustes: ajustes }),
      repartir: () => hacer("lobo_repartir"),
      manejar: (que: "pausar" | "seguir" | "terminar" | "otra" | "sacar" | "pasar" | "cerrar", n?: number) => hacer("lobo_manejar", { p_que: que, p_n: n ?? null }),
      salir: async () => { if (await hacer("lobo_salir")) await mirar(); },
      /** Cuántos segundos faltan para que termine la fase, según el reloj de la base */
      faltan: () => { const s = interno.current.vista?.sala; return s?.resta ?? (s?.hasta ? Math.max(0, (s.hasta - interno.current.diferencia - Date.now()) / 1000) : null); }
    };
  }, [hacer, mirar]);

  const eleccion = elegida && elegida.paso === vista?.sala.paso ? elegida.n : vista?.yo.eleccion ?? null;
  return { vista, afuera, cortado, eleccion, ocupado: enviando > 0, ...acciones };
}
