import Constants from "expo-constants";
import { Platform } from "react-native";
import { ErrorNube, SinConexion, haySesion, propia, rpc } from "./nube";

/**
 * Registro de errores: los anota en la base (función `piedra_error_anotar` o `dragones_error_anotar`) para poder revisarlos después.
 * Nunca falla ni se llama a sí mismo. No hay que pasarle códigos, sesiones ni lo que escribió la persona.
 */
const ultimos = new Map<string, number>();   // para no repetir el mismo error a cada rato

export function anotarError(origen: string, e: unknown, detalle = "") {
  try {
    if (e instanceof SinConexion || (e instanceof ErrorNube && e.esperado) || !haySesion()) return;
    const mensaje = e instanceof Error ? `${e.name === "Error" ? "" : `${e.name}: `}${e.message}` : String(e);
    const clave = `${origen}|${mensaje}`;
    if (Date.now() - (ultimos.get(clave) ?? 0) < 60_000) return;
    ultimos.set(clave, Date.now());
    const donde = detalle || (e instanceof Error && !(e instanceof ErrorNube) ? e.stack ?? "" : "");
    rpc(propia("error_anotar"), {
      p_origen: origen.slice(0, 80), p_mensaje: mensaje.slice(0, 500), p_detalle: donde.slice(0, 2000),
      p_version: `${Platform.OS === "web" ? "web" : "app"} ${Constants.expoConfig?.version ?? "?"}`
    }).catch(() => {});
  } catch { /* anotar un error nunca tiene que causar otro */ }
}

/** Anota también los errores que nadie atrapó. */
export function vigilarErrores() {
  if (Platform.OS === "web") {
    addEventListener("error", e => anotarError("app", e.error ?? e.message));
    addEventListener("unhandledrejection", e => anotarError("app", e.reason));
    return;
  }
  const anterior = ErrorUtils.getGlobalHandler();
  ErrorUtils.setGlobalHandler((e: unknown, fatal?: boolean) => {
    anotarError(fatal ? "app (se cerró)" : "app", e);
    anterior?.(e, fatal);
  });
}
