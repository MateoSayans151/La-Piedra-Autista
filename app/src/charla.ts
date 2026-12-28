import { useSyncExternalStore } from "react";
import { anotarError } from "./errores";
import { cuandoSePierdaDnd, fallo } from "./estado";
import { ErrorNube, SinConexion, funcion, rpc } from "./nube";
import type { Consulta } from "./tipos";

/** La charla con el Oráculo. Vive fuera de la pantalla: la respuesta llega aunque se cambie de pestaña. */
const vacia = { mensajes: [] as Consulta[], pendiente: null as string | null, error: null as string | null, borrador: "" };
type Charla = typeof vacia;

let charla: Charla = vacia;
let cargada = false;
const oyentes = new Set<() => void>();
const cambiar = (parte: Partial<Charla>) => { charla = { ...charla, ...parte }; oyentes.forEach(o => o()); };

export const useCharla = () => useSyncExternalStore(o => { oyentes.add(o); return () => oyentes.delete(o); }, () => charla);
export const escribirBorrador = (borrador: string) => cambiar({ borrador: borrador.slice(0, 1000) });

cuandoSePierdaDnd(() => { cargada = false; cambiar(vacia); });

export async function cargarCharla() {
  if (cargada) return;
  try {
    const viejas = await rpc<Consulta[]>("krabor_consultas_lista");
    if (!charla.mensajes.length) cambiar({ mensajes: viejas });
    cargada = true;
  } catch (e) { anotarError("charla del Oráculo", e); }
}

// "quick-action" es el nombre con que quedó creada en Supabase la función krabor-oraculo
const FUNCION = "quick-action";

export async function preguntar() {
  const pregunta = charla.borrador.trim();
  if (!pregunta || charla.pendiente !== null) return;
  cambiar({ pendiente: pregunta, borrador: "", error: null });
  try {
    const respuesta = await funcion<Consulta>(FUNCION, { pregunta });
    cambiar({ mensajes: [...charla.mensajes, respuesta], pendiente: null });
  } catch (e) {
    cambiar({
      pendiente: null, borrador: pregunta,
      error: e instanceof SinConexion ? "Se cortó la conexión antes de que llegara la respuesta." : e instanceof ErrorNube ? e.message : "No llegó la respuesta."
    });
    if (e instanceof ErrorNube && (e.sinSesion || e.sinDnd)) await fallo("Oráculo", e); else if (!(e instanceof ErrorNube && e.codigo === 400)) anotarError("Oráculo", e);   // los 400 ya los anotó la función del servidor, con más detalle
  }
}
