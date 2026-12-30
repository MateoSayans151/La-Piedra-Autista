import { cambiar, verEstado } from "../../estado";

/** A dónde lleva un aviso al tocarlo. Los libres (`mensaje`) y los que no son del grupo van a la pantalla principal. */
export function abrirAviso({ donde, ref }: { donde?: string; ref?: string; mundo?: string | null }) {
  cambiar({ pestana: 0, pila: donde === "grupo" && ref ? [{ tipo: "juntada", id: ref }] : [], version: verEstado().version + 1 });
}

/** La base le sigue mandando los de D&D a esta app, por las versiones anteriores: no son para acá. */
export const esDeEstaApp = (a: { donde: string }) => a.donde !== "dnd";
