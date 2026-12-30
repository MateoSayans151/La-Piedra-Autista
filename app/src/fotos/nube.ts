import { ErrorNube, funcion } from "../nube";

/** Llama a la función piedra-fotos de Supabase, que es la que habla con Google Drive. */
export async function pedirFotos<T>(accion: "subir" | "ver" | "borrar", args: Record<string, unknown>): Promise<T> {
  try { return await funcion<T>("piedra-fotos", { accion, ...args }); }
  catch (e) {
    if (e instanceof ErrorNube && e.codigo === 404 && e.pista !== "no_esta") throw new ErrorNube("Las fotos todavía no están activadas: falta publicar la función piedra-fotos en Supabase.", { codigo: 404, esperado: true, pista: "sin_drive" });
    throw e;
  }
}
