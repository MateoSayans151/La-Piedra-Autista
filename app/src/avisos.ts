import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import PiedraNativo from "../modules/piedra-nativo";
import { anotarError } from "./errores";
import { PESTANA_ARCADE, abrirMundo, actualizar, cambiar } from "./estado";
import { fechaLinda } from "./fechas";
import { guardarUltimoAviso, iniciar, perfilGuardado, rpc, ultimoAviso } from "./nube";
import type { Aviso } from "./tipos";

/**
 * Notificaciones usando solo Supabase: la base anota los avisos y la app los busca.
 * Con la app abierta, cada minuto. Con la app cerrada, Android la deja mirar cada 15 minutos o más.
 */
const CANAL = "reuniones";
const TAREA = "revisar-avisos";

let revisando: Promise<boolean> | null = null;

/** Busca avisos nuevos y los muestra. Devuelve si hubo alguno. */
export const revisarAvisos = () => (revisando ??= revisar().finally(() => { revisando = null; }));

async function revisar(): Promise<boolean> {
  await iniciar();
  if (!perfilGuardado()) return false;
  const r = await rpc<{ ultimo: number; avisos: Aviso[] }>("piedra_avisos_nuevos", { p_desde: ultimoAviso() });
  for (const a of r.avisos) {
    await Notifications.scheduleNotificationAsync({
      identifier: `aviso-${a.id}`,
      content: { title: a.titulo, body: [fechaLinda(a.fecha), a.texto].filter(Boolean).join("\n"), data: { id: a.ref, donde: a.donde, mundo: a.mundo ?? null } },
      trigger: { channelId: CANAL }
    });
  }
  if (r.ultimo !== ultimoAviso()) await guardarUltimoAviso(r.ultimo);
  return r.avisos.length > 0;
}

/** Lo que corre con la app cerrada. Se define al cargar el archivo, porque Android abre solo el código, sin pantallas. */
TaskManager.defineTask(TAREA, async () => {
  try { await revisarAvisos(); return BackgroundTask.BackgroundTaskResult.Success; }
  catch (e) { anotarError("avisos (app cerrada)", e); return BackgroundTask.BackgroundTaskResult.Failed; }
});

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

/** Prepara el canal, pide permiso y deja programada la revisión con la app cerrada. */
export async function prepararAvisos() {
  try {
    await Notifications.setNotificationChannelAsync(CANAL, { name: "Juntadas y reuniones", importance: Notifications.AndroidImportance.HIGH });
    await BackgroundTask.registerTaskAsync(TAREA, { minimumInterval: 15 });
    if (!(await Notifications.getPermissionsAsync()).granted) await Notifications.requestPermissionsAsync();
  } catch (e) { anotarError("preparar avisos", e); }
}

/** Abre lo que corresponde al tocar una notificación, también si la app estaba cerrada. Devuelve cómo dejar de escuchar. */
export function atenderToques(): () => void {
  const abrir = (r: Notifications.NotificationResponse) => {
    const { id, donde, mundo } = r.notification.request.content.data as { id?: string; donde?: string; mundo?: string | null };
    Notifications.clearLastNotificationResponse();
    if (!id) return;
    if (donde === "dnd") { abrirMundo(mundo ?? null); actualizar(); }   // se actualiza por si recién me suman a ese mundo
    else if (donde === "arcade") cambiar({ enDnd: false, mundo: null, pestana: PESTANA_ARCADE, pila: [] });
    else cambiar({ enDnd: false, mundo: null, pestana: 0, pila: donde === "mensaje" ? [] : [{ tipo: "juntada", id }] });   // los avisos libres están en la pantalla principal
  };
  const ultima = Notifications.getLastNotificationResponse();
  if (ultima) abrir(ultima);
  const oyente = Notifications.addNotificationResponseReceivedListener(abrir);
  return () => oyente.remove();
}

/** Si la app se abrió tocando una notificación que todavía no se atendió. */
export const abiertaPorAviso = () => Notifications.getLastNotificationResponse() !== null;
/** Avisa cuando se toca una notificación. Devuelve cómo dejar de escuchar. */
export function alTocarAviso(hacer: () => void): () => void {
  const oyente = Notifications.addNotificationResponseReceivedListener(hacer);
  return () => oyente.remove();
}

export const bateriaFrenada = () => PiedraNativo.bateriaFrenada();
export const pedirBateria = () => PiedraNativo.pedirBateria();
