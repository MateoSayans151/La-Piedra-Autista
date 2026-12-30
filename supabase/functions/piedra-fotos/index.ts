// Fotos de las juntadas: las guarda, las muestra y las borra en el Google Drive de quien administra (google-drive/Fotos.gs).
// Publicarla con el nombre piedra-fotos y con «Verify JWT» apagado: quién puede hacer qué lo decide la base (10-fotos.sql) con la sesión de la persona.
// Secretos: FOTOS_SCRIPT_URL (termina en /exec) y FOTOS_SCRIPT_CLAVE (la muestra el script al ejecutar «preparar»).
// No escribir nunca en los registros la dirección del script, la clave ni una foto.

const T_BASE = 15000;                    // en milisegundos, por consulta a la base
const T_GOOGLE = 70000;                  // la base deja tomada la foto 90 segundos: esto tiene que ser menos
const PEDIDO_MAXIMO = 2_600_000;         // bytes del pedido entero
const FOTO_MAXIMA = 1_800_000;           // bytes de la foto
const MINI_MAXIMA = 45_000;
const LADO_MAXIMO = 6000;

const ID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;

// Que cualquier página pueda llamar no abre nada: sin la sesión de alguien del grupo, la base no deja seguir.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400"
};
const contestar = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json", ...CORS } });

type Bytes = Uint8Array<ArrayBuffer>;

/** Un problema que se le cuenta a la persona. `esperado`: no es una falla (no tiene permiso, la foto ya no está…). `detalle`: para el registro de errores. */
class Falla extends Error {
  pista: string; esperado: boolean; status: number; detalle: string;
  constructor(mensaje: string, { pista = "", esperado = false, status = 400, detalle = "" } = {}) {
    super(mensaje); this.pista = pista; this.esperado = esperado; this.status = status; this.detalle = detalle;
  }
}

/* ---------- Las fotos ---------- */

const deBase64 = (t: string): Bytes => Uint8Array.from(atob(t), c => c.charCodeAt(0));
function aBase64(b: Uint8Array) {
  let t = "";
  for (let i = 0; i < b.length; i += 0x8000) t += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(t);
}

/**
 * Comprueba que sea un JPEG de verdad, recorriendo sus partes, y lo devuelve sin los datos agregados: dónde y cuándo se sacó, con qué celular, comentarios.
 * La app ya los quita al achicar; esto lo asegura.
 */
export function limpiarJpeg(b: Bytes): { bytes: Bytes; ancho: number; alto: number } | null {
  if (b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const partes: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2, ancho = 0, alto = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const tipo = b[i + 1];
    if (tipo === 0xff) { i++; continue; }   // relleno
    if (tipo === 0xd8 || tipo === 0xd9 || tipo === 0x00 || tipo === 0x01 || (tipo >= 0xd0 && tipo <= 0xd7)) return null;   // no van acá
    const largo = b[i + 2] * 256 + b[i + 3], fin = i + 2 + largo;
    if (largo < 2 || fin > b.length) return null;
    if (tipo >= 0xc0 && tipo <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tipo)) {
      if (largo < 8) return null;
      alto = b[i + 5] * 256 + b[i + 6]; ancho = b[i + 7] * 256 + b[i + 8];
    }
    // Se quedan los datos que hacen falta para dibujarla: JFIF (e0), color (e2 con perfil ICC) y Adobe (ee)
    const dato = tipo >= 0xe0 && tipo <= 0xef, perfil = tipo === 0xe2 && String.fromCharCode(...b.subarray(i + 4, i + 15)) === "ICC_PROFILE";
    if (tipo !== 0xfe && (!dato || tipo === 0xe0 || tipo === 0xee || perfil)) partes.push(b.subarray(i, fin));
    i = fin;
    if (tipo === 0xda) {   // desde acá es el dibujo, hasta la marca de final. Lo que venga después se descarta
      let f = b.length - 2;
      while (f > i && !(b[f] === 0xff && b[f + 1] === 0xd9)) f--;
      if (f <= i || !ancho || !alto || ancho > LADO_MAXIMO || alto > LADO_MAXIMO) return null;
      partes.push(b.subarray(i, f + 2));
      const bytes = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
      let n = 0;
      for (const p of partes) { bytes.set(p, n); n += p.length; }
      return { bytes, ancho, alto };
    }
  }
  return null;
}

function revisar(texto: unknown, maximo: number) {
  if (typeof texto !== "string" || !texto.startsWith("/9j/")) throw new Falla("Esa foto no sirve: tiene que ser un JPEG.", { esperado: true });
  if (texto.length > maximo * 4 / 3 + 4) throw new Falla("La foto es demasiado pesada.", { esperado: true, status: 413 });
  let limpia: ReturnType<typeof limpiarJpeg> = null;
  try { limpia = limpiarJpeg(deBase64(texto)); } catch { /* no era base64 */ }
  if (!limpia) throw new Falla("Esa foto no sirve: el archivo está dañado o no es una imagen.", { esperado: true });
  return { ...limpia, texto: aBase64(limpia.bytes) };
}

/* ---------- La base ---------- */

/** La llave de servicio, que Supabase le da a la función sola: la nueva (sb_secret_…) o, si no está, la de antes. */
function llaveDeServicio(): string {
  try {
    const nuevas = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>;
    const una = nuevas.default ?? Object.values(nuevas)[0];
    if (una) return una;
  } catch { /* no estaba bien escrita: se usa la otra */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

async function base<T>(nombre: string, args: Record<string, unknown>, cabeceras: Record<string, string>): Promise<T> {
  let r: Response, cuerpo: string;
  try {
    r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${nombre}`, {
      method: "POST", body: JSON.stringify(args), signal: AbortSignal.timeout(T_BASE), headers: { "Content-Type": "application/json", ...cabeceras } });
    cuerpo = await r.text();
  } catch (e) { throw new Falla("La base de datos no respondió. Probá de nuevo en un rato.", { status: 503, detalle: `${nombre}: ${(e as Error).name}` }); }
  let d: { message?: string; hint?: string; code?: string } | null = null;
  try { d = cuerpo ? JSON.parse(cuerpo) : null; } catch { /* no era JSON */ }
  if (r.ok) return d as T;
  if (d?.code === "P0001") throw new Falla(d.message ?? "No se pudo.", { pista: d.hint ?? "", esperado: true });   // lo decidió la base
  if (d?.code === "PGRST202") throw new Falla("Falta actualizar la base de datos: hay que correr en Supabase 10-fotos.sql.", { status: 503, detalle: nombre });
  if (r.status === 401 || r.status === 403) throw new Falla("La sesión venció. Volvé a abrir la app.", { status: 401, esperado: true });
  throw new Falla("La base de datos contestó con un error. Probá de nuevo en un rato.", { status: 503, detalle: `${nombre}: HTTP ${r.status} ${d?.code ?? ""}` });
}
/** Lo que ninguna app puede llamar: leer y anotar qué archivo de Drive es cada foto. */
function propia<T>(nombre: string, args: Record<string, unknown>): Promise<T> {
  const llave = llaveDeServicio();
  return base<T>(nombre, args, { apikey: llave, ...(llave.startsWith("eyJ") ? { Authorization: `Bearer ${llave}` } : {}) }).catch(e => {   // la nueva va solo en apikey
    // Que falle la llave de la función no es que haya vencido la sesión de la persona
    throw e instanceof Falla && e.status === 401 ? new Falla("La base de datos no aceptó a la función de las fotos. Probá de nuevo en un rato.", { status: 503, detalle: `${nombre}: sin permiso` }) : e;
  });
}

/* ---------- Google ---------- */

type Contestacion = { ok?: true; archivo?: string; datos?: string; error?: string };

async function google(pedido: Record<string, unknown>): Promise<Contestacion> {
  const direccion = (Deno.env.get("FOTOS_SCRIPT_URL") ?? "").trim(), clave = (Deno.env.get("FOTOS_SCRIPT_CLAVE") ?? "").trim();
  if (!direccion || !clave) throw new Falla("Todavía no está conectado Google Drive: faltan los secretos FOTOS_SCRIPT_URL y FOTOS_SCRIPT_CLAVE en Supabase.", { pista: "sin_drive", status: 503 });
  if (!/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(direccion)) throw new Falla("El secreto FOTOS_SCRIPT_URL no es correcto: tiene que ser la dirección de la aplicación web, terminada en /exec.", { pista: "sin_drive", status: 503 });
  let r: Response, cuerpo: string;
  try {
    // Google contesta desde otra dirección: hay que seguir la redirección
    r = await fetch(direccion, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...pedido, clave }), redirect: "follow", signal: AbortSignal.timeout(T_GOOGLE) });
    cuerpo = await r.text();
  } catch (e) {   // nunca el mensaje del error: trae la dirección
    const tarde = ["TimeoutError", "AbortError"].includes((e as Error).name);
    throw new Falla("Google Drive no contestó. Probá de nuevo en un rato.", { pista: tarde ? "tarde" : "reintentar", status: 503, detalle: `google: ${(e as Error).name}` });
  }
  let d: Contestacion | null = null;
  try { d = JSON.parse(cuerpo) as Contestacion; } catch { /* contestó una página */ }
  if (!d || typeof d !== "object") {
    if (r.status >= 500 || r.status === 429) throw new Falla("Google Drive no contestó. Probá de nuevo en un rato.", { pista: "reintentar", status: 503, detalle: `google: HTTP ${r.status}` });
    throw new Falla("El script de Google no está bien publicado: «Quién tiene acceso» tiene que decir «Cualquier usuario».", { pista: "sin_drive", status: 503, detalle: `google: HTTP ${r.status}, sin JSON` });
  }
  if (d.ok) return d;
  switch (d.error) {
    case "clave": throw new Falla("La clave de Google no coincide: revisá el secreto FOTOS_SCRIPT_CLAVE en Supabase.", { pista: "sin_drive", status: 503 });
    case "lleno": throw new Falla("No hay más lugar en el Google Drive.", { pista: "sin_drive", status: 503 });
    case "no_esta": throw new Falla("Esta foto ya no está en Google Drive.", { pista: "no_esta", esperado: true, status: 404 });
    case "ocupado": throw new Falla("Google Drive está ocupado. Probá de nuevo en un rato.", { pista: "reintentar", status: 503 });
    default: throw new Falla("Google Drive no pudo hacerlo. Probá de nuevo en un rato.", { pista: "reintentar", status: 503, detalle: `google: ${d.error === "pedido" ? "pedido rechazado" : "error del script"}` });
  }
}

/* ---------- Lo que se puede pedir ---------- */

type Preguntar = <T>(nombre: string, args: Record<string, unknown>) => Promise<T>;   // a la base, con la sesión de la persona

async function subir(pedido: Record<string, unknown>, preguntar: Preguntar) {
  const { id, juntada } = pedido;
  if (!ID.test(String(juntada))) throw new Falla("No se entendió el pedido.", { esperado: true });
  const foto = revisar(pedido.foto, FOTO_MAXIMA), mini = revisar(pedido.mini, MINI_MAXIMA);
  const r = await preguntar<{ hecha: boolean; carpeta: string; nombre: string }>("piedra_foto_empezar", { p_id: id, p_juntada: juntada, p_ancho: foto.ancho, p_alto: foto.alto, p_mini: mini.texto });
  if (r.hecha) return { ok: true };
  try {
    const { archivo } = await google({ accion: "guardar", foto: id, juntada, carpeta: r.carpeta, nombre: r.nombre, datos: foto.texto });
    if (!archivo || !/^[\w-]{10,200}$/.test(archivo)) throw new Falla("Google Drive no pudo hacerlo. Probá de nuevo en un rato.", { pista: "reintentar", status: 503, detalle: "google: sin archivo" });
    await propia("piedra_al_foto_terminar", { p_id: id, p_drive: archivo });
  } catch (e) {
    // Si Google tardó de más puede estar guardándola igual: ahí queda tomada hasta que se venza, así no se duplica
    if (!(e instanceof Falla && e.pista === "tarde")) await propia("piedra_al_foto_soltar", { p_id: id }).catch(() => {});
    throw e;
  }
  return { ok: true };
}

async function ver({ id }: Record<string, unknown>, preguntar: Preguntar) {
  await preguntar("piedra_foto_puedo_ver", { p_id: id });
  const { datos } = await google({ accion: "leer", foto: id, archivo: await propia<string>("piedra_al_foto_drive", { p_id: id }) });
  if (!datos?.startsWith("/9j/")) throw new Falla("Esta foto ya no está en Google Drive.", { pista: "no_esta", esperado: true, status: 404 });
  return { foto: datos };
}

async function borrar({ id }: Record<string, unknown>, preguntar: Preguntar) {
  await preguntar("piedra_foto_puedo_borrar", { p_id: id });
  await google({ accion: "borrar", foto: id, archivo: await propia<string>("piedra_al_foto_drive", { p_id: id }) });
  await propia("piedra_al_foto_borrada", { p_id: id });
  return { ok: true };
}

const ACCIONES: Record<string, (pedido: Record<string, unknown>, preguntar: Preguntar) => Promise<unknown>> = { subir, ver, borrar };

/** Lee el pedido sin juntar en memoria más de lo permitido. */
async function leerPedido(req: Request): Promise<Record<string, unknown>> {
  const pesada = () => new Falla("La foto es demasiado pesada.", { esperado: true, status: 413 });
  if (Number(req.headers.get("content-length") ?? 0) > PEDIDO_MAXIMO) throw pesada();
  const trozos: Uint8Array[] = [];
  let n = 0;
  if (req.body) for await (const t of req.body as unknown as AsyncIterable<Uint8Array>) { n += t.length; if (n > PEDIDO_MAXIMO) throw pesada(); trozos.push(t); }
  const todo = new Uint8Array(n);
  let i = 0;
  for (const t of trozos) { todo.set(t, i); i += t.length; }
  try {
    const d = JSON.parse(new TextDecoder().decode(todo));
    if (d && typeof d === "object") return d;
  } catch { /* no era JSON */ }
  throw new Falla("No se entendió el pedido.", { esperado: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const sesion = { Authorization: req.headers.get("Authorization") ?? "", apikey: req.headers.get("apikey") ?? "" };
  const preguntar: Preguntar = (nombre, args) => base(nombre, args, sesion);
  let que = "";
  try {
    if (req.method !== "POST" || !sesion.Authorization) throw new Falla("Hay que entrar a la app.", { esperado: true, status: 401 });
    const pedido = await leerPedido(req);
    const accion = Object.hasOwn(ACCIONES, String(pedido.accion)) ? ACCIONES[String(pedido.accion)] : null;
    if (!accion || !ID.test(String(pedido.id))) throw new Falla("No se entendió el pedido.", { esperado: true });
    que = String(pedido.accion);
    return contestar(await accion(pedido, preguntar));
  } catch (e) {
    const f = e instanceof Falla ? e : new Falla("Algo salió mal con las fotos. Probá de nuevo.", { status: 500, detalle: (e as Error).name });
    if (!f.esperado) {
      const tarea = preguntar("piedra_error_anotar", { p_origen: `fotos: ${que}`, p_mensaje: f.message, p_detalle: f.detalle, p_version: "" }).catch(() => {});
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime?.waitUntil?.(tarea);
    }
    // P0001 le dice a la app que no es una falla suya; «anotado», que ya quedó en el registro
    return contestar({ message: f.message, hint: f.pista, code: f.esperado ? "P0001" : "anotado" }, f.status);
  }
});
