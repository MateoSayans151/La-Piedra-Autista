import { useSyncExternalStore } from "react";
import { anotarError } from "./errores";
import { ErrorNube, SinConexion, guardarPerfil, olvidar, olvidarDnd } from "./nube";
import type { Casa, Integrante, Juego, Juntada, Perfil, Reunion, SeccionWiki } from "./tipos";

/** Pantallas que se abren encima de las pestañas. El título y el contenido de cada una están en navegacion.tsx. */
export type Pantalla =
  // La Piedra
  | { tipo: "juntada"; id: string }
  | { tipo: "editarJuntada"; juntada: Juntada | null }
  | { tipo: "editarCasa"; casa: Casa | null }
  | { tipo: "editarJuego"; juego: Juego | null }
  | { tipo: "integrante"; id: string }
  | { tipo: "editarIntegrante"; integrante: Pick<Integrante, "id" | "nombre" | "sobre"> }
  | { tipo: "miCuenta" }
  | { tipo: "editarMensaje" }                 // escribirle un aviso al grupo
  | { tipo: "errores" }
  // Dungeons & Dragons
  | { tipo: "ficha"; id: string }
  | { tipo: "entrada"; id: string; titulo: string }
  | { tipo: "grupo"; seccion: SeccionWiki; grupo: string }
  | { tipo: "editarReunion"; reunion: Reunion | null }
  | { tipo: "mesa" };

/** Estado de la app mientras está abierta. */
const inicial = {
  yo: null as Perfil | null,              // quién soy en el grupo (null = todavía no entró)
  enDnd: false,                           // false = La Piedra, true = Dungeons & Dragons
  pestana: 0,                             // pestaña de La Piedra
  pestanaDnd: 0,                          // pestaña de D&D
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
export const useEsDm = () => useEstado(e => e.yo?.dnd?.es_dm === true);
export const useEsAdmin = () => useEstado(e => e.yo?.admin === true);

/* ---------- Acciones ---------- */

export const ir = (p: Pantalla) => cambiar({ pila: [...estado.pila, p] });
export const volver = () => cambiar({ pila: estado.pila.slice(0, -1) });
export const actualizar = () => cambiar({ version: estado.version + 1 });
export const avisar = (texto: string) => cambiar({ mensaje: { texto, numero: (estado.mensaje?.numero ?? 0) + 1 } });
export const salirDeDnd = () => cambiar({ pila: [], enDnd: false });

/** Otras partes de la app (como la charla del Oráculo) se anotan acá para borrar lo suyo al perder el acceso. */
const alPerderDnd: (() => void)[] = [];
export const cuandoSePierdaDnd = (f: () => void) => { alPerderDnd.push(f); };

/** Lo que hay que hacer al salir del grupo en este dispositivo (la versión web apaga los avisos). */
const alCerrar: (() => void)[] = [];
export const cuandoSeCierre = (f: () => void) => { alCerrar.push(f); };

export async function guardarYo(perfil: Perfil) {
  if (!perfil.dnd) { alPerderDnd.forEach(f => f()); await olvidarDnd(); }
  await guardarPerfil(perfil);
  cambiar({ yo: perfil });
}

/** Cierra la sesión de este celular. */
export async function cerrar() {
  [...alPerderDnd, ...alCerrar].forEach(f => f());
  await olvidar();
  cambiar({ ...inicial, mensaje: estado.mensaje, version: estado.version });
}

/** Muestra un error y hace lo que corresponda si se perdió el acceso. */
export async function fallo(origen: string, e: unknown) {
  anotarError(origen, e);
  if (e instanceof ErrorNube && e.sinSesion) await cerrar();
  if (e instanceof ErrorNube && e.sinDnd) { salirDeDnd(); actualizar(); }
  avisar(e instanceof ErrorNube || e instanceof SinConexion ? e.message : "Algo salió mal. Probá de nuevo.");
}

/** Hace algo contra la nube mostrando el error si falla. Devuelve si salió bien. */
export async function hacer(origen: string, que: () => Promise<unknown>): Promise<boolean> {
  try { await que(); return true; } catch (e) { await fallo(origen, e); return false; }
}
