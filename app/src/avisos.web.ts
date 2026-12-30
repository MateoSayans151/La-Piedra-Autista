import { alVolver, prepararAvisos, sePuede } from "./avisosPush";
import { PESTANA_ARCADE, abrirMundo, actualizar, avisar, cambiar, verEstado } from "./estado";
import { guardarUltimoAviso, iniciar, perfilGuardado, rpc, ultimoAviso } from "./nube";
import type { Aviso } from "./tipos";

export { prepararAvisos };

/**
 * Los avisos en la versión web. Con la app abierta se fija cada minuto si hay algo nuevo, para actualizar lo que se ve.
 * Con la app cerrada los manda la función piedra-push de Supabase y los muestra public/avisos-sw.js, si la persona los activó (avisosPush.ts).
 */
export async function revisarAvisos(): Promise<boolean> {
  await iniciar();
  if (!perfilGuardado()) return false;
  const r = await rpc<{ ultimo: number; avisos: Aviso[] }>("piedra_avisos_nuevos", { p_desde: ultimoAviso() });
  if (r.ultimo !== ultimoAviso()) await guardarUltimoAviso(r.ultimo);
  return r.avisos.length > 0;
}

/* ---------- Tocar un aviso ---------- */

type Destino = { donde: string; ref: string; mundo?: string };

/** Si la app se abrió desde un aviso, el destino viene en la dirección: …/#aviso=grupo.<id> o …/#aviso=dnd.<id>.<mundo> */
function leerDestino(): Destino | null {
  const [, donde, ref, mundo] = location.hash.match(/^#aviso=(\w*)\.([\w-]*)(?:\.([\w-]*))?$/) ?? [];
  if (donde === undefined) return null;
  history.replaceState(history.state, "", location.pathname);
  return { donde, ref, mundo };
}

let pendiente = leerDestino();   // se guarda hasta que la app termine de abrir
const oyentes = new Set<() => void>();

function tocaron(destino: Destino) {
  pendiente = destino;
  oyentes.forEach(o => o());
}

function abrirPendiente() {
  if (!pendiente) return;
  const { donde, ref, mundo } = pendiente;
  pendiente = null;
  if (donde === "dnd") { abrirMundo(mundo || null); actualizar(); }   // se actualiza por si recién me suman a ese mundo
  else if (donde === "arcade") cambiar({ enDnd: false, mundo: null, pestana: PESTANA_ARCADE, pila: [], version: verEstado().version + 1 });
  else cambiar({ enDnd: false, mundo: null, pestana: 0, pila: donde === "grupo" && ref ? [{ tipo: "juntada", id: ref }] : [], version: verEstado().version + 1 });   // los avisos libres están en la pantalla principal
}

addEventListener("hashchange", () => { const d = leerDestino(); if (d) tocaron(d); });
if (sePuede) {
  navigator.serviceWorker.addEventListener("message", ({ data }: MessageEvent<{ tipo: string; titulo?: string } & Destino>) => {
    if (data?.tipo === "abrir") tocaron({ donde: data.donde, ref: data.ref, mundo: data.mundo });
    if (!perfilGuardado()) return;
    if (data?.tipo === "llego") { actualizar(); if (data.titulo) avisar(data.titulo); }
    if (data?.tipo === "cambio") void prepararAvisos();
  });
  navigator.serviceWorker.startMessages();
}

export function atenderToques(): () => void {
  abrirPendiente();
  document.addEventListener("visibilitychange", alVolver);
  const dejar = alTocarAviso(abrirPendiente);
  return () => { dejar(); document.removeEventListener("visibilitychange", alVolver); };
}

export const abiertaPorAviso = () => pendiente !== null;
export function alTocarAviso(hacer: () => void): () => void {
  oyentes.add(hacer);
  return () => { oyentes.delete(hacer); };
}

export const bateriaFrenada = () => false;
export const pedirBateria = () => {};
