import { abrirMundo, actualizar } from "../../estado";

/** A dónde lleva un aviso al tocarlo: a su mundo. */
export function abrirAviso({ mundo }: { donde?: string; ref?: string; mundo?: string | null }) {
  abrirMundo(mundo || null);
  actualizar();   // por si recién me suman a ese mundo
}

export const esDeEstaApp = (_: { donde: string }) => true;
