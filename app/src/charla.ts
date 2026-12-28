import { useSyncExternalStore } from "react";
import { anotarError } from "./errores";
import { cuandoSePierdanMundos, dondeEs, fallo, verEstado } from "./estado";
import { ErrorNube, SinConexion, funcion, rpc } from "./nube";
import type { Consulta } from "./tipos";

/**
 * Las charlas con el Oráculo: una por mundo y otra solo de reglas (mundo null).
 * Viven fuera de la pantalla: la respuesta llega aunque se cambie de pestaña o de mundo.
 */
const vacia = { mensajes: [] as Consulta[], pendiente: null as string | null, error: null as string | null, borrador: "", cargada: false };
type Charla = typeof vacia;

let charlas = new Map<string | null, Charla>();
const oyentes = new Set<() => void>();
const ver = (mundo: string | null) => charlas.get(mundo) ?? vacia;
const cambiar = (mundo: string | null, parte: Partial<Charla>) => { charlas.set(mundo, { ...ver(mundo), ...parte }); oyentes.forEach(o => o()); };

export const useCharla = (mundo: string | null) => useSyncExternalStore(o => { oyentes.add(o); return () => oyentes.delete(o); }, () => ver(mundo));
export const escribirBorrador = (mundo: string | null, borrador: string) => cambiar(mundo, { borrador: borrador.slice(0, 1000) });

let perdidas = 0;   // si se pierde el acceso con una respuesta en camino, esa respuesta se descarta
cuandoSePierdanMundos(mundos => {
  perdidas++;
  if (mundos) mundos.forEach(m => charlas.delete(m)); else charlas = new Map();
  for (const [mundo, c] of charlas) if (c.pendiente !== null) charlas.set(mundo, { ...c, pendiente: null, borrador: c.pendiente });
  oyentes.forEach(o => o());
});

export async function cargarCharla(mundo: string | null) {
  if (ver(mundo).cargada) return;
  const antes = perdidas;
  try {
    const viejas = await rpc<Consulta[]>("krabor_consultas_lista", dondeEs(mundo));
    if (antes === perdidas) cambiar(mundo, { cargada: true, ...(ver(mundo).mensajes.length ? {} : { mensajes: viejas }) });
  } catch (e) { anotarError("charla del Oráculo", e); }
}

// "quick-action" es el nombre con que quedó creada en Supabase la función krabor-oraculo
const FUNCION = "quick-action";
const VIEJA = "Falta actualizar el Oráculo: el que está publicado todavía no sabe elegir el mundo. Hay que volver a publicar en Supabase la función quick-action.";

/** La función dice qué mundo usó. La versión anterior no lo dice y usa siempre el mismo: su respuesta solo vale para ese. */
function esDeAca(r: Consulta, mundo: string | null) {
  if (mundo === null) return r.general === true;
  return r.mundo === undefined ? verEstado().yo?.dnd?.mundo_id === mundo : r.mundo === mundo;
}

export async function preguntar(mundo: string | null) {
  const { borrador, pendiente } = ver(mundo);
  const pregunta = borrador.trim();
  if (!pregunta || pendiente !== null) return;
  const antes = perdidas;
  cambiar(mundo, { pendiente: pregunta, borrador: "", error: null });
  try {
    const respuesta = await funcion<Consulta>(FUNCION, { pregunta, ...(mundo ? { mundo } : { general: true }) });
    if (antes !== perdidas) return;
    if (!esDeAca(respuesta, mundo)) throw new ErrorNube(VIEJA, { codigo: 400 });
    cambiar(mundo, { mensajes: [...ver(mundo).mensajes, respuesta], pendiente: null });
  } catch (e) {
    if (antes !== perdidas) return;
    cambiar(mundo, {
      pendiente: null, borrador: pregunta,
      error: e instanceof SinConexion ? "Se cortó la conexión antes de que llegara la respuesta." : e instanceof ErrorNube ? e.message : "No llegó la respuesta."
    });
    if (e instanceof ErrorNube && (e.sinSesion || e.sinDnd)) await fallo("Oráculo", e); else if (!(e instanceof ErrorNube && e.codigo === 400)) anotarError("Oráculo", e);   // los 400 ya los anotó la función del servidor, con más detalle
  }
}
