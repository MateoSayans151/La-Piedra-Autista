import type { Ganador, Reparto, Rol } from "./tipos";

/** Los roles y cómo se cuentan. Las reglas que valen son las de la base; acá están explicadas. */

export const MINIMO = 5, MAXIMO = 18;

const SOSPECHA = "Marcá de quién sospechás. No le pasa nada a nadie, pero al final se ve quién tuvo mejor olfato.";

export const ROLES: Record<Rol, { nombre: string; plural: string; bando: string; es: string; noche: string }> = {
  lobo: { nombre: "Lobo", plural: "Lobos", bando: "Ganás con la manada", es: "De noche, la manada elige una víctima. De día, hacete el distraído.", noche: "Elegí a quién atacar. Va por la persona que más lobos marquen; si empatan, se sortea." },
  vidente: { nombre: "Vidente", plural: "Videntes", bando: "Ganás con el pueblo", es: "Cada noche averiguás si alguien es lobo.", noche: "Elegí a quién mirar. La respuesta aparece acá cuando amanece." },
  medico: { nombre: "Médico", plural: "Médicos", bando: "Ganás con el pueblo", es: "Cada noche cuidás a alguien de los lobos.", noche: "Elegí a quién cuidar. Podés ser vos, pero no la misma persona dos noches seguidas." },
  cazador: { nombre: "Cazador", plural: "Cazadores", bando: "Ganás con el pueblo", es: "Si te matan o te echan, alcanzás a disparar una vez.", noche: SOSPECHA },
  bruja: { nombre: "Bruja", plural: "Brujas", bando: "Ganás con el pueblo", es: "Tenés dos pociones, y cada una sirve una sola vez.", noche: "Elegite a vos y usás la de vida: esta noche los lobos no matan a nadie. Elegí a otra persona y la envenenás. Con «Nadie», las guardás." },
  bufon: { nombre: "Bufón", plural: "Bufones", bando: "Ganás por tu cuenta", es: "Ganás si el pueblo te echa en una votación. Si te matan, perdés.", noche: SOSPECHA },
  aldeano: { nombre: "Aldeano", plural: "Aldeanos", bando: "Ganás con el pueblo", es: "No tenés poderes: lo tuyo es hablar, dudar y votar.", noche: SOSPECHA }
};
export const ORDEN = Object.keys(ROLES) as Rol[];
export const ESPECIALES: Rol[] = ["vidente", "medico", "cazador", "bruja", "bufon"];

/** El reparto que propone la base (función `lobo_reparto`). */
export const repartoSugerido = (n: number): Reparto => ({
  lobo: n < 8 ? 1 : n < 12 ? 2 : n < 16 ? 3 : 4, vidente: 1, medico: 1, cazador: Number(n >= 8), bruja: Number(n >= 10), bufon: Number(n >= 13)
});
export const contar = (r: Reparto) => ORDEN.reduce((suma, rol) => suma + (r[rol] ?? 0), 0);

export const gano = (rol: Rol, g: Ganador) => g === "lobos" ? rol === "lobo" : g === "bufon" ? rol === "bufon" : g === "pueblo" && rol !== "lobo" && rol !== "bufon";

/** «Ana», «Ana y Beto», «Ana, Beto y Caro» */
export const juntar = (nombres: string[]) => nombres.length < 2 ? nombres[0] ?? "" : `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
export const minutos = (s: number) => s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
