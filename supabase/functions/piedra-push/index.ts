// Manda los avisos a la versión web con la app cerrada (Web Push). La llama solo la base, cuando se anota un aviso (5-avisos-web.sql).
// Publicarla con el nombre piedra-push y con «Verify JWT» apagado: la base no tiene sesión, se identifica con un secreto que se controla acá.
// No necesita ninguna configuración: las claves se generan solas la primera vez y quedan guardadas en la base.
// No escribir nunca en los registros el texto de un aviso, una dirección de envío ni una clave.

const CONTACTO = "https://la-piedra-autista.vercel.app";   // los servicios de avisos piden saber de quién es el servidor

const T_TOTAL = 120000;      // en milisegundos. Supabase corta la función a los 150 segundos
const T_ENVIO = 10000;       // por envío
const T_BASE = 15000;        // por consulta a la base
const A_LA_VEZ = 10;
const DIA = 86400;           // en segundos

// Los mismos que controla la base. Se mira de nuevo acá porque es quien hace la llamada
const SERVICIOS = /^https:\/\/(([a-z0-9-]+\.)+push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)\//;

type Aviso = { id: number; titulo: string; texto: string; fecha: string | null; donde: string; ref: string };
type Envio = { id: number; endpoint: string; p256dh: string; auth: string; aviso: Aviso };
type Llaves = { publica: string; privada: string };
type Resultado = { id: number; como: "ok" | "baja" | "despues" | "no"; espera?: number; error?: string };
type Bytes = Uint8Array<ArrayBuffer>;

const texto = (t: string): Bytes => new TextEncoder().encode(t);
const aBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deBase64 = (t: string): Bytes => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
function juntar(...partes: Uint8Array[]): Bytes {
  const todo = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) { todo.set(p, i); i += p.length; }
  return todo;
}

/* ---------- Cifrado: RFC 8291 y RFC 8188 (aes128gcm) ---------- */

async function derivar(material: Bytes, sal: Bytes, info: Bytes, largo: number): Promise<Bytes> {
  const clave = await crypto.subtle.importKey("raw", material, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, clave, largo * 8));
}

/** Cifra para un solo dispositivo. `propias` y `sal` se sortean en cada envío: solo se pasan para comprobar el ejemplo de la RFC. */
export async function cifrar(contenido: Bytes, p256dh: string, auth: string, propias?: CryptoKeyPair, sal: Bytes = crypto.getRandomValues(new Uint8Array(16))): Promise<Bytes> {
  const deEl = deBase64(p256dh);
  const suClave = await crypto.subtle.importKey("raw", deEl, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const par = propias ?? await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const mia = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const compartido = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: suClave }, par.privateKey, 256));
  const material = await derivar(compartido, deBase64(auth), juntar(texto("WebPush: info\0"), deEl, mia), 32);
  const clave = await derivar(material, sal, texto("Content-Encoding: aes128gcm\0"), 16);
  const vez = await derivar(material, sal, texto("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", clave, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: vez }, aes, juntar(contenido, new Uint8Array([2]))));   // 2 = último bloque
  return juntar(sal, new Uint8Array([0, 0, 16, 0, mia.length]), mia, cifrado);   // bloque de 4096
}

/* ---------- Firma: RFC 8292 (VAPID) ---------- */

async function generarLlaves(): Promise<Llaves> {
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  return {
    publica: aBase64(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey))),
    privada: JSON.stringify(await crypto.subtle.exportKey("jwk", par.privateKey))
  };
}

/** Prepara la firma. Sirve una por cada servicio (Apple, Google…), así que se reusa. */
export async function firmante({ publica, privada }: Llaves) {
  const clave = await crypto.subtle.importKey("jwk", JSON.parse(privada), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const hechas = new Map<string, Promise<string>>();
  const firmar = async (aud: string) => {
    const cuerpo = [{ typ: "JWT", alg: "ES256" }, { aud, exp: Math.floor(Date.now() / 1000) + DIA / 2, sub: CONTACTO }].map(x => aBase64(texto(JSON.stringify(x)))).join(".");
    const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, clave, texto(cuerpo));
    return `vapid t=${cuerpo}.${aBase64(new Uint8Array(firma))}, k=${publica}`;
  };
  return (endpoint: string) => {
    const aud = new URL(endpoint).origin;
    if (!hechas.has(aud)) hechas.set(aud, firmar(aud));
    return hechas.get(aud)!;
  };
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

class ErrorBase extends Error {
  pista: string;
  constructor(mensaje: string, pista: string) { super(mensaje); this.pista = pista; }
}

async function base<T>(nombre: string, args: Record<string, unknown>): Promise<T> {
  const llave = llaveDeServicio();
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${nombre}`, {
    method: "POST", body: JSON.stringify(args), signal: AbortSignal.timeout(T_BASE),
    headers: { "Content-Type": "application/json", apikey: llave, ...(llave.startsWith("eyJ") ? { Authorization: `Bearer ${llave}` } : {}) }   // la nueva va solo en apikey
  });
  const cuerpo = await r.text();
  if (r.ok) return (cuerpo ? JSON.parse(cuerpo) : null) as T;
  let e: { hint?: string; code?: string } = {};
  try { e = JSON.parse(cuerpo) ?? {}; } catch { /* no era JSON */ }
  throw new ErrorBase(`${nombre}: HTTP ${r.status} ${e.code ?? ""}`.trim(), e.hint ?? "");
}

/* ---------- Mandar ---------- */

/** Cuánto lo guarda el servicio si el celular está apagado: hasta la fecha de la juntada, entre una hora y tres días. */
const duracion = ({ fecha }: Aviso) => !fecha ? DIA : Math.round(Math.min(3 * DIA, Math.max(3600, (new Date(fecha).getTime() - Date.now()) / 1000)));

async function mandar(e: Envio, firma: (endpoint: string) => Promise<string>): Promise<Resultado> {
  const servicio = e.endpoint.match(SERVICIOS)?.[1];
  if (!servicio) return { id: e.id, como: "baja" };
  let cuerpo: Bytes;
  try { cuerpo = await cifrar(texto(JSON.stringify(e.aviso)), e.p256dh, e.auth); }
  catch { return { id: e.id, como: "baja", error: "Un dispositivo mandó claves que no sirven." }; }   // no es un punto de la curva
  const nombre = servicio.split(".").slice(-2).join(".");
  try {
    const r = await fetch(e.endpoint, {
      method: "POST", body: cuerpo, redirect: "manual", signal: AbortSignal.timeout(T_ENVIO),
      headers: {
        Authorization: await firma(e.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
        TTL: String(duracion(e.aviso)), Urgency: "normal",   // normal = «mensaje o calendario» en la RFC 8030
        Topic: `aviso-${e.aviso.id}`                          // si se manda dos veces, el servicio se queda con uno
      }
    });
    const detalle = await r.text().catch(() => "");
    if (r.ok) return { id: e.id, como: "ok" };
    if (r.status === 404 || r.status === 410) return { id: e.id, como: "baja" };
    const motivo = detalle.match(/"reason"\s*:\s*"(\w{1,40})"/)?.[1] ?? "";   // Apple dice qué pasó con una sola palabra
    const error = `${nombre} contestó ${r.status} ${motivo}`.trim();
    if (r.status === 429 || r.status >= 500) return { id: e.id, como: "despues", espera: Math.min(3600, parseInt(r.headers.get("retry-after") ?? "") || 0), error };
    return { id: e.id, como: "no", error };
  } catch { return { id: e.id, como: "despues", error: `${nombre} no contestó.` }; }
}

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Manda todo lo que haya, insiste con lo que falló y termina antes de que Supabase corte. */
async function repartir(primeros: Envio[], llaves: Llaves, secreto: string, fin: number) {
  const firma = await firmante(llaves);
  let envios = primeros;
  while (envios.length) {
    let falta: number | null = null;
    for (let i = 0; i < envios.length; i += A_LA_VEZ) {   // se anota cada tanda: si algo se corta, lo ya mandado no se repite
      const r = await Promise.all(envios.slice(i, i + A_LA_VEZ).map(e => mandar(e, firma)));
      falta = await base<number | null>("piedra_al_terminar_push", { p_resultados: r.map(({ id, como, espera }) => ({ id, como, espera: espera ?? 0 })), p_error: r.find(x => x.error)?.error ?? null });
    }
    if (falta === null || Date.now() + falta * 1000 > fin) return;   // lo que quede sale con el próximo aviso, o cuando alguien abra la app
    await esperar(falta * 1000 + 200);
    envios = (await base<{ envios: Envio[] }>("piedra_al_reclamar_push", { p_secreto: secreto })).envios;
  }
}

const contestar = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

Deno.serve(async (pedido: Request) => {
  const fin = Date.now() + T_TOTAL;
  const secreto = pedido.headers.get("x-piedra-secreto") ?? "";
  if (pedido.method !== "POST" || !/^[0-9a-f]{64}$/.test(secreto)) return contestar({ error: "No autorizado." }, 403);
  try {
    const { envios, publica, privada } = await base<{ envios: Envio[]; publica: string | null; privada: string | null }>("piedra_al_reclamar_push", { p_secreto: secreto });
    let llaves = publica && privada ? { publica, privada } : null;
    if (!llaves) { const nuevas = await generarLlaves(); llaves = await base<Llaves>("piedra_al_guardar_llaves", { p_publica: nuevas.publica, p_privada: nuevas.privada }); }
    // Se contesta enseguida y se sigue mandando: la base no se queda esperando
    const trabajo = repartir(envios, llaves, secreto, fin).catch(e => console.error("repartir:", (e as Error).message));
    if (typeof EdgeRuntime === "undefined") await trabajo; else EdgeRuntime.waitUntil(trabajo);
    return contestar({ envios: envios.length }, 202);
  } catch (e) {
    if (e instanceof ErrorBase && e.pista === "secreto") return contestar({ error: "No autorizado." }, 403);
    console.error("piedra-push:", (e as Error).message);
    return contestar({ error: "No se pudo." }, 500);
  }
});
