import AsyncStorage from "@react-native-async-storage/async-storage";
import PiedraNativo from "../modules/piedra-nativo";
import { APP } from "@app/datos";
import { alCambiarEnOtraPestana } from "./navegador";
import { llave, url } from "./servidor";
import type { Perfil, PerfilDnd } from "./tipos";

/* Conexión directa con Supabase (la dirección está en configuracion.ts). Cada celular tiene su propia sesión y la base decide qué puede ver. */

/** Un error que mandó el servidor. `sinSesion`: hay que volver a entrar. `sinDnd`: no tiene acceso a ese mundo. `sinInvitacion`: falta o venció. */
export class ErrorNube extends Error {
  /** true = lo decidió la base (falta un dato, no hay permiso…): no es una falla de la app. */
  readonly esperado: boolean;
  readonly sinSesion: boolean;
  readonly sinDnd: boolean;
  readonly sinInvitacion: boolean;
  readonly codigo: number;
  readonly pista: string;   // lo que agrega el servidor para que la app sepa qué hacer
  constructor(mensaje: string, extra: { sinSesion?: boolean; sinDnd?: boolean; sinInvitacion?: boolean; codigo?: number; esperado?: boolean; pista?: string } = {}) {
    super(mensaje);
    this.sinSesion = extra.sinSesion ?? false;
    this.sinDnd = extra.sinDnd ?? false;
    this.sinInvitacion = extra.sinInvitacion ?? false;
    this.codigo = extra.codigo ?? 0;
    this.pista = extra.pista ?? "";
    this.esperado = extra.esperado ?? false;
  }
}
export class SinConexion extends Error {
  constructor() { super("No hay conexión. Revisá internet."); }
}

/* ---------- Lo que se guarda en el celular ---------- */

type Sesion = { acceso: string; renovar: string; vence: number };
type Guardado = { sesion: Sesion | null; perfil: Perfil | null; aviso: number | null };

const CLAVE = APP.clave;
const PAGINA = "pagina:";
let guardado: Guardado = { sesion: null, perfil: null, aviso: null };
let inicio: Promise<void> | null = null;

const escribir = () => AsyncStorage.setItem(CLAVE, JSON.stringify(guardado));

/** Lee lo guardado una sola vez. Hay que esperarla antes de usar cualquier otra cosa de este archivo. */
export const iniciar = () => (inicio ??= leerGuardado());

async function leerGuardado() {
  const texto = await AsyncStorage.getItem(CLAVE);
  if (texto) guardado = JSON.parse(texto) as Guardado;
  else await traerVersionVieja();
}

/** En la web puede haber varias pestañas con la misma sesión: si otra la renovó, la que tiene esta ya no sirve. */
async function releer() {
  const texto = await AsyncStorage.getItem(CLAVE);
  if (texto) guardado = JSON.parse(texto) as Guardado;
}
alCambiarEnOtraPestana(CLAVE, () => void releer());

/** Al actualizar desde la versión 2 (hecha en Kotlin) se conserva la sesión, así nadie tiene que volver a entrar. */
async function traerVersionVieja() {
  const v = PiedraNativo.leerSesionVieja();
  if (!v.renovar) return;
  const viejo = v.perfil ? JSON.parse(v.perfil) as Perfil | PerfilDnd : null;
  guardado = {
    sesion: { acceso: v.acceso ?? "", renovar: v.renovar, vence: Number(v.vence) || 0 },
    // La primera versión guardaba solo el perfil de D&D
    perfil: viejo && "es_dm" in viejo ? { nombre: viejo.nombre, admin: viejo.es_dm, dnd: viejo } : viejo,
    aviso: v.aviso === undefined ? null : Number(v.aviso)
  };
  await escribir();
  PiedraNativo.borrarSesionVieja();
}

export const perfilGuardado = () => guardado.perfil;
export async function guardarPerfil(perfil: Perfil) { guardado.perfil = perfil; await escribir(); }

/** Hasta qué aviso ya se mostró (null = recién instalada). */
export const ultimoAviso = () => guardado.aviso;
export async function guardarUltimoAviso(id: number) { guardado.aviso = id; await escribir(); }

export const haySesion = () => guardado.sesion !== null;

let borradas = 0;   // cuántas veces se borró: lo de D&D que se pidió antes no se vuelve a guardar, porque puede ser de un mundo que se perdió

async function borrarPaginas(empiezan = "") {
  borradas++;
  const claves = (await AsyncStorage.getAllKeys()).filter(c => c.startsWith(PAGINA + empiezan));
  if (claves.length) await AsyncStorage.multiRemove(claves);
}
/** Borra del celular lo guardado de D&D cuando se pierde el acceso. */
export const olvidarDnd = () => borrarPaginas("krabor_");

export async function olvidar() {
  guardado = { sesion: null, perfil: null, aviso: null };
  await escribir();
  await borrarPaginas();
}

/* ---------- Pedidos ---------- */

type Args = Record<string, unknown>;

export async function pedir(ruta: string, cuerpo: Args, token: string | null, espera = 20000): Promise<string> {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), espera);
  let r: Response, texto: string;
  try {
    r = await fetch(url + ruta, {
      method: "POST", signal: corte.signal, body: JSON.stringify(cuerpo),
      headers: { "Content-Type": "application/json", apikey: llave, ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    texto = await r.text();
  } catch { throw new SinConexion(); } finally { clearTimeout(reloj); }
  if (r.ok) return texto;

  let e: { error_code?: string; code?: string; hint?: string; message?: string; msg?: string } = {};
  try { e = JSON.parse(texto) ?? {}; } catch { /* el servidor no mandó JSON */ }
  if (e.error_code === "anonymous_provider_disabled") throw new ErrorNube("Falta activar «Allow anonymous sign-ins» en Supabase.");
  if (e.code === "PGRST202") throw new ErrorNube("Falta actualizar la base de datos: hay que correr en Supabase los archivos .sql que falten.", { codigo: r.status });
  throw new ErrorNube(e.message || e.msg || `El servidor respondió con un error (${r.status}).`, {
    sinSesion: e.hint === "sin_grupo" || r.status === 401, sinDnd: e.hint === "sin_sesion", sinInvitacion: e.hint === "sin_invitacion", codigo: r.status, pista: e.hint ?? "",
    esperado: e.code === "P0001" || e.code === "anotado" || e.hint === "sin_grupo" || e.hint === "sin_sesion"   // P0001 = "raise exception" de nuestro SQL; "anotado" = ya quedó en el registro
  });
}

async function guardarSesion(texto: string) {
  const s = JSON.parse(texto) as { access_token: string; refresh_token: string; expires_in?: number };
  guardado.sesion = { acceso: s.access_token, renovar: s.refresh_token, vence: Date.now() + (s.expires_in ?? 3600) * 1000 };
  await escribir();
  return s.access_token;
}

let renovando: Promise<string> | null = null;   // si varios pedidos necesitan renovar, se hace una sola vez

async function token(): Promise<string> {
  await iniciar();
  const s = guardado.sesion;
  if (!s) throw new ErrorNube(APP.textos.sinEntrar, { sinSesion: true, esperado: true });
  if (s.vence - 60000 > Date.now()) return s.acceso;
  return (renovando ??= renovar(s.renovar).finally(() => { renovando = null; }));
}

async function renovar(refresh_token: string) {
  try { return await guardarSesion(await pedir("/auth/v1/token?grant_type=refresh_token", { refresh_token }, null)); }
  catch (e) {
    if (!(e instanceof ErrorNube)) throw e;
    if (![400, 401, 403].includes(e.codigo)) throw new ErrorNube("El servidor no responde. Probá en un rato.", { codigo: e.codigo });
    throw new ErrorNube(APP.textos.sesionVencida, { sinSesion: true, esperado: true });
  }
}

const leer = <T>(texto: string) => (texto.trim() ? JSON.parse(texto) : null) as T;

/** El nombre de una función propia de cada app: con "perfil", piedra_perfil o dragones_perfil. */
export const propia = (nombre: string) => `${APP.clave}_${nombre}`;

/** Llama a una función de la base. */
export async function rpc<T = unknown>(nombre: string, args: Args = {}): Promise<T> {
  return leer<T>(await pedir(`/rest/v1/rpc/${nombre}`, args, await token()));
}

const pagina = (nombre: string, args: Args) => PAGINA + nombre + JSON.stringify(args);

/** Lo último que se vio, para abrir rápido y sin conexión. */
export async function leerPagina<T>(nombre: string, args: Args): Promise<T | null> {
  try { return leer<T>(await AsyncStorage.getItem(pagina(nombre, args)) ?? ""); } catch { return null; }
}

/** Igual que `rpc`, y además guarda el resultado en el celular. */
export async function rpcGuardando<T>(nombre: string, args: Args): Promise<T> {
  const antes = borradas;
  const texto = await pedir(`/rest/v1/rpc/${nombre}`, args, await token());
  if (antes === borradas || !nombre.startsWith("krabor_")) await AsyncStorage.setItem(pagina(nombre, args), texto).catch(() => {});
  return leer<T>(texto);
}

/** Llama a una Edge Function de Supabase. Espera más, porque el Oráculo puede tardar. */
export async function funcion<T>(nombre: string, args: Args): Promise<T> {
  return leer<T>(await pedir(`/functions/v1/${nombre}`, args, await token(), 150000));
}

/* ---------- Entrar ---------- */

/** Crea la sesión de este celular la primera vez. */
async function abrirSesion() { if (!haySesion()) await guardarSesion(await pedir("/auth/v1/signup", {}, null)); }

/** `invitacion` puede ser el código solo, el enlace o el mensaje entero que lo trae. */
export async function registrar(nombre: string, apellido: string, invitacion: string) {
  await abrirSesion();
  return rpc<Perfil>("piedra_registrar", { p_nombre: nombre, p_apellido: apellido, p_invitacion: invitacion.match(/[0-9a-f]{32}/i)?.[0] ?? invitacion.trim() });
}

/** En La Piedra, para quien ya estaba y cambió de celular. En Dragones es la única forma de entrar, y cada código suma un mundo. */
export async function entrarConCodigo(texto: string) {
  await abrirSesion();
  return rpc<Perfil>(APP.entrar, { p_codigo: codigo(texto) });
}

/** Acepta el código solo, un enlace o un mensaje entero que lo contenga (también las invitaciones viejas, KRABOR.…). */
function codigo(texto: string): string {
  const vieja = texto.match(/(?:KRABOR|PIEDRA)\.([A-Za-z0-9_-]+)/);
  if (vieja) try { return (JSON.parse(atob(vieja[1].replace(/-/g, "+").replace(/_/g, "/"))) as { c: string }).c; } catch { /* no era una invitación */ }
  return texto.match(/#i=([0-9a-f]{12})\b/i)?.[1] ?? texto.match(/\b[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}\b/i)?.[0] ?? texto;
}
