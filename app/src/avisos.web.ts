import { guardarUltimoAviso, iniciar, perfilGuardado, rpc, ultimoAviso } from "./nube";
import type { Aviso } from "./tipos";

/**
 * Los avisos en la versión web: por ahora no hay notificaciones ni se pide permiso.
 * Con la app abierta se fija igual cada minuto si hay algo nuevo, para actualizar lo que se ve.
 */
export async function revisarAvisos(): Promise<boolean> {
  await iniciar();
  if (!perfilGuardado()) return false;
  const r = await rpc<{ ultimo: number; avisos: Aviso[] }>("piedra_avisos_nuevos", { p_desde: ultimoAviso() });
  if (r.ultimo !== ultimoAviso()) await guardarUltimoAviso(r.ultimo);
  return r.avisos.length > 0;
}

export async function prepararAvisos() {}
export const atenderToques = () => () => {};
export const abiertaPorAviso = () => false;
export const alTocarAviso = (_hacer: () => void) => () => {};
export const bateriaFrenada = () => false;
export const pedirBateria = () => {};
