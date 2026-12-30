import AsyncStorage from "@react-native-async-storage/async-storage";
import { alCambiarEnOtraPestana } from "../navegador";
import { ErrorNube, pedir, perfilGuardado, rpc } from "../nube";
import type { Respuesta } from "./tipos";

/**
 * Quien es del grupo juega con su sesión de siempre. Un invitado tiene una sesión anónima aparte, guardada en otro lugar: para el resto de la
 * app no existe, así que nunca queda «adentro» del grupo ni se piden datos del grupo con ella.
 */
export const soyDelGrupo = () => perfilGuardado() !== null;

type Sesion = { acceso: string; renovar: string; vence: number };
const CLAVE = "lobo-invitado";
let sesion: Sesion | null = null;
let renovando: Promise<string> | null = null;

async function leer() {
  const texto = await AsyncStorage.getItem(CLAVE);
  sesion = texto ? JSON.parse(texto) as Sesion : null;
}
let leida: Promise<void> | null = null;
alCambiarEnOtraPestana(CLAVE, () => void leer());

async function guardar(texto: string) {
  const s = JSON.parse(texto) as { access_token: string; refresh_token: string; expires_in?: number };
  sesion = { acceso: s.access_token, renovar: s.refresh_token, vence: Date.now() + (s.expires_in ?? 3600) * 1000 };
  await AsyncStorage.setItem(CLAVE, JSON.stringify(sesion));
  return s.access_token;
}
async function renovar(refresh_token: string) {
  try { return await guardar(await pedir("/auth/v1/token?grant_type=refresh_token", { refresh_token }, null)); }
  catch (e) {
    if (e instanceof ErrorNube && [400, 401, 403].includes(e.codigo)) { sesion = null; await AsyncStorage.removeItem(CLAVE); }
    throw e;
  }
}
/** `crear`: si no hay sesión, abre una. Se hace recién al entrar a una sala, no por mirar la pantalla. */
async function token(crear: boolean): Promise<string | null> {
  await (leida ??= leer());
  if (!sesion) return crear ? guardar(await pedir("/auth/v1/signup", {}, null)) : null;
  if (sesion.vence - 60_000 > Date.now()) return sesion.acceso;
  return (renovando ??= renovar(sesion.renovar).finally(() => { renovando = null; }));
}

const NADA: Respuesta = { t: 0 };   // lobo_salir no contesta nada

export async function llamar(funcion: string, args: Record<string, unknown> = {}): Promise<Respuesta> {
  if (soyDelGrupo()) return await rpc<Respuesta | null>(funcion, args) ?? NADA;
  const t = await token(funcion === "lobo_entrar");
  if (!t) return { ...NADA, afuera: "nada" };
  const texto = await pedir(`/rest/v1/rpc/${funcion}`, args, t);
  return texto.trim() ? JSON.parse(texto) as Respuesta : NADA;
}

/** Saca el código de lo que sea que hayan pegado: el código solo, el enlace o el mensaje entero. */
export const codigoDe = (texto: string) =>
  (texto.match(/#lobo=([0-9a-z]{6})/i)?.[1] ?? texto.match(/\b[0-9a-z]{3}-?[0-9a-z]{3}\b/i)?.[0] ?? texto).replace(/[^0-9a-z]/gi, "").toUpperCase();
export const legible = (codigo: string) => `${codigo.slice(0, 3)}-${codigo.slice(3)}`;
