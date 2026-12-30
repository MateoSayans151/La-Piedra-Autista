import { APP } from "@app/datos";
import { anotarError } from "./errores";
import { avisar, cambiar, cuandoSeCierre, useEstado } from "./estado";
import { enSafariDeIphone, esIphone } from "./navegador";
import { ErrorNube, SinConexion, propia, rpc } from "./nube";

/** Activar y apagar los avisos con la app cerrada. Es solo de la versión web: la app de Android no usa este archivo. */

const ELEGIDO = `${APP.clave}-avisos`;      // "si" = los activó en este navegador
const CALLADO = `${APP.clave}-avisos-despues`;   // tocó «Ahora no»
const ARCHIVO = "/avisos-sw.js";

let llave: string | null = null;   // la clave pública del servidor. null = no están disponibles: todavía no se instalaron en Supabase

export const sePuede = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const quiere = () => localStorage.getItem(ELEGIDO) === "si";

/** Cómo están los avisos en este dispositivo: es lo que decide qué se muestra. */
function situacion() {
  if (!llave) return "nada";
  if (enSafariDeIphone) return "instalar";
  if (!sePuede) return esIphone ? "viejo" : "nada";
  if (Notification.permission === "denied") return "rechazados";
  return quiere() && Notification.permission === "granted" ? "activos" : "apagados";
}
export const useSituacion = () => useEstado(situacion);

export const useCallado = () => useEstado(() => localStorage.getItem(CALLADO) === "si");
export function callar() { localStorage.setItem(CALLADO, "si"); redibujar(); }
const redibujar = () => cambiar({});

const deBase64 = (t: string) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const aBase64 = (b: ArrayBuffer | null) => b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "";

/** Deja este dispositivo suscripto y se lo cuenta a la base. Si ya lo estaba, solo confirma que siga igual. */
async function suscribir(clave: string) {
  await navigator.serviceWorker.register(ARCHIVO, { updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  let s = await pushManager.getSubscription();
  if (s && aBase64(s.options.applicationServerKey) !== clave) { await s.unsubscribe(); s = null; }
  s ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(clave) });
  await rpc(propia("push_guardar"), { ...APP.alSuscribir, p_endpoint: s.endpoint, p_p256dh: aBase64(s.getKey("p256dh")), p_auth: aBase64(s.getKey("auth")) });
}

async function desuscribir() {
  localStorage.removeItem(ELEGIDO);
  if (!sePuede) return;
  const registro = await navigator.serviceWorker.getRegistration();
  await (await registro?.pushManager.getSubscription())?.unsubscribe();
}
cuandoSeCierre(() => { localStorage.removeItem(CALLADO); desuscribir().catch(e => anotarError("apagar avisos", e)); });

/** Hay que llamarla directo desde el toque, sin esperar nada antes: iPhone solo deja pedir el permiso así. */
export async function activarAvisos() {
  const clave = llave;
  if (!clave) return;
  const permiso = await Notification.requestPermission();
  if (permiso === "granted") {
    await suscribir(clave);
    localStorage.setItem(ELEGIDO, "si");
    avisar("Listo: te van a llegar los avisos.");
  }
  redibujar();
}

export async function apagarAvisos() {
  await rpc(propia("push_borrar"));
  await desuscribir();
  redibujar();
}

/** Al entrar: pregunta si están disponibles y, si la persona los tenía activados, confirma que este dispositivo siga suscripto. */
export async function prepararAvisos(insistir = true) {
  let r: { llave: string | null } | null = null;
  try { r = await rpc(propia("push_estado")); llave = r?.llave ?? null; }
  catch (e) {
    llave = null;
    if (!(e instanceof SinConexion) && !(e instanceof ErrorNube && (e.esperado || e.codigo === 404))) anotarError("preparar avisos", e);   // 404: falta el SQL en Supabase
  }
  redibujar();
  if (!llave && r && insistir) setTimeout(() => void prepararAvisos(false), 8000);   // la primera vez de todas, el servidor tarda unos segundos en armar la clave
  if (!llave || situacion() !== "activos") return;
  limpiar();
  try { await suscribir(llave); } catch (e) { anotarError("preparar avisos", e); }
}

/** Al volver a la app. */
export function alVolver() {
  if (document.visibilityState !== "visible") return;
  if (llave) limpiar(); else void prepararAvisos(false);
}

/** Con la app a la vista ya no hacen falta las notificaciones que quedaron. */
function limpiar() {
  if (!sePuede || document.visibilityState !== "visible") return;
  navigator.serviceWorker.getRegistration().then(r => r?.getNotifications()).then(todas => todas?.forEach(n => n.close())).catch(() => {});
}
