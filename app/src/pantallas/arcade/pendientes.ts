import AsyncStorage from "@react-native-async-storage/async-storage";
import { anotarError } from "../../errores";
import { actualizar, cuandoSeCierre } from "../../estado";
import { ErrorNube, haySesion, iniciar, rpc } from "../../nube";
import type { ResultadoArcade } from "../../tipos/arcade";

/**
 * Los puntajes que falta anotar. Se guardan en el celular antes de mandarlos: si se corta internet o se cierra la app, no se pierden.
 * Se reintenta solo hasta que la base conteste. Mandar dos veces el mismo no cambia nada.
 */
type Pendiente = { partida: string; puntaje: number; detalle: number[] | null };

const CLAVE = "arcade:pendientes";
const ESPERAS = [3, 5, 10, 20, 60];   // segundos entre intentos

let pendientes: Pendiente[] = [];
const oyentes = new Set<(partida: string, r: ResultadoArcade | ErrorNube) => void>();
let reloj: ReturnType<typeof setTimeout> | null = null;
let fallidos = 0;

const guardar = () => AsyncStorage.setItem(CLAVE, JSON.stringify(pendientes)).catch(e => anotarError("arcade", e));
function sacar(partida: string) { pendientes = pendientes.filter(p => p.partida !== partida); void guardar(); }

/** Avisa cuando un puntaje quedó anotado, o por qué la base no lo aceptó. Devuelve cómo dejar de escuchar. */
export function alAnotar(hacer: (partida: string, r: ResultadoArcade | ErrorNube) => void): () => void {
  oyentes.add(hacer);
  return () => { oyentes.delete(hacer); };
}

/** Guarda un puntaje y lo manda. La respuesta llega por `alAnotar`. Devuelve si se pudo ya mismo. */
export async function anotar(p: Pendiente): Promise<boolean> {
  pendientes = [...pendientes, p];
  await guardar();
  return mandar(p);
}

async function mandar(p: Pendiente): Promise<boolean> {
  try {
    const r = await rpc<ResultadoArcade>("arcade_terminar", { p_partida: p.partida, p_puntaje: p.puntaje, p_detalle: p.detalle });
    fallidos = 0;
    sacar(p.partida);
    oyentes.forEach(o => o(p.partida, r));
    actualizar();
    return true;
  } catch (e) {
    if (e instanceof ErrorNube && e.esperado) {   // la base dijo que no: insistir no sirve
      sacar(p.partida);
      oyentes.forEach(o => o(p.partida, e));
      return true;
    }
    anotarError("arcade", e);
    fallidos++;
    programar();
    return false;
  }
}

function programar() {
  if (reloj || !pendientes.length) return;
  reloj = setTimeout(async () => {
    reloj = null;
    for (const p of pendientes) if (haySesion() && !await mandar(p)) break;   // sin internet no tiene sentido probar los demás
  }, ESPERAS[Math.min(fallidos, ESPERAS.length - 1)] * 1000);
}

cuandoSeCierre(() => { pendientes = []; void AsyncStorage.removeItem(CLAVE).catch(() => {}); });

// Al abrir la app: lo que quedó de la vez anterior
iniciar().then(() => AsyncStorage.getItem(CLAVE)).then(t => {
  if (!t || !haySesion()) return;
  pendientes = [...JSON.parse(t) as Pendiente[], ...pendientes];
  programar();
}).catch(e => anotarError("arcade", e));
