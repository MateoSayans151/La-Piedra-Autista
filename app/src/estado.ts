import { useSyncExternalStore } from "react";
import { APP } from "@app/datos";
import { anotarError } from "./errores";
import { ErrorNube, SinConexion, guardarPerfil, olvidar, olvidarDnd, perfilGuardado } from "./nube";
import type { JuegoArcade } from "./tipos/arcade";
import type { Casa, Integrante, Juego, Juntada, MiMundo, Mundo, Perfil, Reunion, SeccionWiki } from "./tipos";

/** Pantallas que se abren encima de las pestañas. El título y el contenido de cada una están en el Navegacion.tsx de su app. */
export type Pantalla =
  // La Piedra
  | { tipo: "juntada"; id: string }
  | { tipo: "editarJuntada"; juntada: Juntada | null }
  | { tipo: "album"; juntada: string }       // las fotos de una juntada
  | { tipo: "foto"; juntada: string; id: string }
  | { tipo: "albumes" }
  | { tipo: "editarCasa"; casa: Casa | null }
  | { tipo: "editarJuego"; juego: Juego | null }
  | { tipo: "integrante"; id: string }
  | { tipo: "editarIntegrante"; integrante: Pick<Integrante, "id" | "nombre" | "sobre"> }
  | { tipo: "editarMensaje" }                 // escribirle un aviso al grupo
  // Las dos apps
  | { tipo: "miCuenta" }
  | { tipo: "errores" }
  | { tipo: "arcade"; juego: JuegoArcade }
  | { tipo: "lobo" }                          // Hombre Lobo, del Arcade
  // Dragones: para cualquier mundo
  | { tipo: "editarMundo"; mundo: Mundo | null }
  | { tipo: "sumarMundo" }                    // entrar a otro mundo con un código
  | { tipo: "oraculoReglas" }
  | { tipo: "reglamento" }
  | { tipo: "miNombre"; mundo: MiMundo }
  // Dragones: adentro de un mundo
  | { tipo: "ficha"; id: string }
  | { tipo: "entrada"; id: string; titulo: string }
  | { tipo: "grupo"; seccion: SeccionWiki; grupo: string }
  | { tipo: "editarReunion"; reunion: Reunion | null }
  | { tipo: "mesa" }
  | { tipo: "invitar" }                       // el DM manda las invitaciones
  | { tipo: "conectar" };

/** Estado de la app mientras está abierta. */
const inicial = {
  yo: null as Perfil | null,              // quién soy (null = todavía no entró)
  pestana: 0,                             // pestaña de La Piedra o, en Dragones, la del mundo abierto
  mundo: null as string | null,           // Dragones: en qué mundo estoy (null = la lista de mundos)
  pila: [] as Pantalla[],                 // pantallas abiertas, la última es la que se ve
  version: 0,                             // sube para volver a pedir los datos
  seccionWiki: "partidas" as SeccionWiki,
  dialogos: [] as (() => void)[],         // ventanitas abiertas: cómo se cierra cada una
  paraCopiar: null as string | null,      // texto que no se pudo compartir (solo pasa en la web)
  mensaje: null as { texto: string; numero: number } | null   // cartelito de abajo
};
export type Estado = typeof inicial;

let estado: Estado = inicial;
const oyentes = new Set<() => void>();

export const verEstado = () => estado;
export function cambiar(parte: Partial<Estado>) {
  estado = { ...estado, ...parte };
  oyentes.forEach(o => o());
}
/** Usa una parte del estado y redibuja cuando cambia. Ej.: `useEstado(e => e.version)`. */
export function useEstado<T>(elegir: (e: Estado) => T): T {
  return useSyncExternalStore(o => { oyentes.add(o); return () => oyentes.delete(o); }, () => elegir(estado));
}
const elMundo = (e: Estado): MiMundo | null => e.yo?.mundos?.find(m => m.id === e.mundo) ?? null;
/** El mundo en el que estoy, con mi lugar en él. */
export const useMundo = () => useEstado(elMundo);
/** Si dirijo el mundo en el que estoy. En otro puedo ser jugador. */
export const useEsDm = () => useEstado(e => elMundo(e)?.es_dm === true);
/** Lo que se le agrega a cada pedido de D&D: el mundo en el que estoy o, desde la lista de mundos, solo lo que sirve para todos. */
export const useDonde = () => dondeEs(useEstado(e => e.mundo));
export const dondeEs = (mundo: string | null) => mundo ? { p_mundo: mundo } : { p_general: true };
export const useEsAdmin = () => useEstado(e => e.yo?.admin === true);

/** Qué pestaña de La Piedra es el Arcade: ahí llevan sus avisos. */
export const PESTANA_ARCADE = 3;

/* ---------- Acciones ---------- */

export const ir = (p: Pantalla) => cambiar({ pila: [...estado.pila, p] });
export const volver = () => cambiar({ pila: estado.pila.slice(0, -1), dialogos: [] });   // de una vez: dos cambios seguidos confunden al historial del navegador
export const actualizar = () => cambiar({ version: estado.version + 1 });
export const avisar = (texto: string) => cambiar({ mensaje: { texto, numero: (estado.mensaje?.numero ?? 0) + 1 } });
/** Entra a un mundo por la primera pestaña. Con null vuelve a la lista. */
export const abrirMundo = (mundo: string | null) => cambiar({ mundo, pestana: 0, pila: [], seccionWiki: "partidas" });

/** Otras partes de la app (como la charla del Oráculo) se anotan acá para borrar lo suyo al perder el acceso a unos mundos (null = a todos). */
const alPerderMundos: ((mundos: string[] | null) => void)[] = [];
export const cuandoSePierdanMundos = (f: (mundos: string[] | null) => void) => { alPerderMundos.push(f); };

/** Borra lo guardado de D&D. Las páginas se borran todas, también las de los otros mundos: se vuelven a bajar solas. */
async function perderMundos(mundos: string[] | null) {
  alPerderMundos.forEach(f => f(mundos));
  await olvidarDnd();
}

/** Lo que hay que hacer al salir en este dispositivo (la versión web apaga los avisos). */
const alCerrar: (() => void)[] = [];
export const cuandoSeCierre = (f: () => void) => { alCerrar.push(f); };

export async function guardarYo(perfil: Perfil) {
  if (!APP.conMundos) {
    const guardado = perfilGuardado();
    if (guardado?.dnd || guardado?.mundos) await olvidarDnd();   // venía de una versión con D&D: lo que quedó en el celular ya no se usa
    const { dnd: _, mundos: __, ...yo } = perfil;
    await guardarPerfil(yo);
    return cambiar({ yo });
  }
  // Si en algún mundo ya no soy quien era (me sacaron, dejé de ser DM…), lo guardado puede tener cosas que ya no puedo ver
  const antes = perfilGuardado()?.mundos, ahora = perfil.mundos ?? [];
  const perdidos = antes?.filter(m => !ahora.some(n => n.id === m.id && n.miembro === m.miembro && n.es_dm === m.es_dm)).map(m => m.id);
  if (!perdidos || (perdidos.length && !ahora.length)) await perderMundos(null); else if (perdidos.length) await perderMundos(perdidos);
  await guardarPerfil(perfil);
  const afuera = estado.mundo !== null && !ahora.some(m => m.id === estado.mundo);
  cambiar({ yo: perfil, ...(afuera ? { mundo: null, pestana: 0, pila: [] } : {}) });
  if (afuera) avisar("Ya no participás en ese mundo.");
}

/** Cierra la sesión de este celular. */
export async function cerrar() {
  alPerderMundos.forEach(f => f(null));
  alCerrar.forEach(f => f());
  await olvidar();
  cambiar({ ...inicial, mensaje: estado.mensaje, version: estado.version });
}

/** Muestra un error y hace lo que corresponda si se perdió el acceso. */
export async function fallo(origen: string, e: unknown) {
  anotarError(origen, e);
  if (e instanceof ErrorNube && e.sinSesion) await cerrar();
  if (e instanceof ErrorNube && e.sinDnd) {
    const { mundo } = estado;
    await perderMundos(mundo ? [mundo] : null);
    abrirMundo(null);
    actualizar();
  }
  avisar(e instanceof ErrorNube || e instanceof SinConexion ? e.message : "Algo salió mal. Probá de nuevo.");
}

/** Hace algo contra la nube mostrando el error si falla. Devuelve si salió bien. */
export async function hacer(origen: string, que: () => Promise<unknown>): Promise<boolean> {
  try { await que(); return true; } catch (e) { await fallo(origen, e); return false; }
}
