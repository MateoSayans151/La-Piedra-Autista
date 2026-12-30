import { compartir } from "../externo";
import { legible } from "./nube";
import { direccionWeb } from "./telefono";

export const enlaceDe = (codigo: string) => { const d = direccionWeb(); return d ? `${d}/#lobo=${codigo}` : ""; };

/** El código va después del # para que nunca llegue al servidor de la página. */
export async function compartirSala(codigo: string) {
  const enlace = enlaceDe(codigo);
  await compartir(enlace
    ? `¿Jugás al Hombre Lobo? Abrí este enlace, poné un apodo y entrás. No hace falta instalar nada:\n\n${enlace}`
    : `¿Jugás al Hombre Lobo? El código de la sala es ${legible(codigo)}.`, "Invitar a la partida");
}
