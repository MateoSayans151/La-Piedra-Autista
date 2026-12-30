/** Lo que devuelve la base. Los nombres son los mismos que usa el SQL. */

export type Respuesta = "si" | "no" | "quizas";

/** Quién soy en D&D (según el usuario de Foundry). */
export type PerfilDnd = { id: string; nombre: string; es_dm: boolean; mundo: string; mundo_id?: string; sincronizado: string | null };
/** Un mundo en el que participo. `soy` es mi nombre ahí y `miembro` su id: se puede ser DM en uno y jugar en otro. */
export type MiMundo = { id: string; nombre: string; sistema_nombre: string; archivado: boolean; conectado: boolean; miembro: string; soy: string; es_dm: boolean };
/**
 * Quién soy. En La Piedra, en el grupo: `admin` lo administra, y `dnd` y `mundos` son para las versiones anteriores (se descartan).
 * En Dragones: `mundos` son los que abrí en este dispositivo, `crea` si puedo crear otros y `admin` si dirijo el primero de todos (ve los errores).
 */
export type Perfil = { id?: string; nombre: string; sobre?: string; admin: boolean; crea?: boolean; dnd?: PerfilDnd | null; mundos?: MiMundo[] };

export type Integrante = {
  id: string; nombre: string; sobre: string; admin: boolean; yo: boolean; unido: boolean; miembro: string | null; juegos: string[];
};
export type Casa = { id: string; nombre: string; direccion: string; notas: string; editable: boolean };
export type Juego = {
  id: string; nombre: string; minimo: number | null; maximo: number | null; minutos: number | null; notas: string;
  descripcion: string; foto: number | null;   // `foto` es la versión: cambia con cada foto nueva y es null si no tiene
  duenio: string; duenio_id: string; mio: boolean; editable: boolean;
};
export type TipoCosa = "juego" | "bebida" | "comida" | "otro";
export type Cosa = { id: string; tipo: TipoCosa; texto: string; juego: string | null; lleva: string | null; lo_llevo: boolean; borrable: boolean };
export type Contestacion = { id?: string; nombre: string; respuesta: Respuesta | null };
export type TipoJuntada = "comun" | "juegos" | "futbol";
/** Lo propio de una juntada de fútbol. `lado` son los jugadores por equipo; los montos van en pesos. */
export type Partido = {
  lado: number; mapa: string; reservo: string | null; reservo_id: string | null; reserve_yo: boolean; por_persona: number | null; total: number | null;
  editable: boolean;   // puedo cambiar la reserva y el precio
};
export type Juntada = {
  tipo: TipoJuntada; partido: Partido | null;
  id: string; titulo: string; fecha: string; notas: string; cancelada: boolean; casa: string | null; lugar: string; direccion: string;
  organiza: string | null; editable: boolean; mi_respuesta: Respuesta | null; respuestas: Contestacion[]; cosas: Cosa[];
};
export type Aviso = { id: number; titulo: string; texto: string; fecha: string | null; donde: "grupo" | "dnd" | "arcade"; ref: string; mundo?: string | null };

/* ---------- Dungeons & Dragons ---------- */

/** Un mundo en la lista. */
export type Mundo = {
  id: string; nombre: string; descripcion: string; sistema: string; sistema_nombre: string; archivado: boolean; conectado: boolean;
  participo: boolean; es_dm: boolean; soy: string | null; editable: boolean; dirige: string | null;
  proxima: { titulo: string; fecha: string; mi_respuesta: Respuesta | null } | null;
};
/**
 * Un jugador de un mundo. `manual`: sumado desde la app, sin usuario de Foundry. `apodo`: el nombre que se puso, si no es el de Foundry.
 * `dragones`: en cuántos dispositivos entró a Dragones, y `celulares` cuenta también los que entran por una versión vieja de La Piedra. `codigo`: el que todavía no usó.
 */
export type Miembro = { id: string; nombre: string; apodo: string | null; es_dm: boolean; manual: boolean; soy_yo: boolean; codigo: string | null; dragones: number; celulares: number };
export type Conexion = { clave: string; foundry_nombre: string | null; sincronizado: string | null };
export type Reunion = {
  id: string; titulo: string; fecha: string; lugar: string; notas: string; cancelada: boolean; mi_respuesta: Respuesta | null; respuestas: Contestacion[];
};
export type CosaFicha = { nombre: string; tipo: string; cantidad: number; equipado: boolean; usos: string; nivel: number | null; preparado: boolean; texto: string };
export type DatosFicha = {
  basica?: boolean; sistema?: string;   // de un sistema que el módulo no conoce: solo trae el nombre y las notas
  clase: string; especie: string; trasfondo: string; pg: number; pg_max: number; pg_temp: number;
  ca: number | null; velocidad: string; iniciativa: number | null; competencia: number | null; percepcion: number | null;
  caracteristicas?: { nombre: string; valor: number; mod: number; salvacion: number }[];
  habilidades?: { nombre: string; total: number; competente: boolean }[];
  espacios?: { nombre: string; valor: number; max: number }[];
  monedas?: Record<string, number>; estados?: string[];
  objetos?: CosaFicha[]; rasgos?: CosaFicha[]; conjuros?: CosaFicha[]; historia?: string;
};
export type Ficha = { id: string; nombre: string; datos: DatosFicha; actualizado: string; jugadores?: string[] };
export type SeccionWiki = "partidas" | "mundo" | "diarios" | "reglas";
export type EntradaWiki = { id: string; grupo: string; titulo: string; secreto: boolean; extracto?: string };
export type PaginaWiki = EntradaWiki & { seccion: SeccionWiki; contenido: string };
export type Consulta = { id: string; pregunta: string; respuesta: string; fuentes: { id: string; titulo: string }[] | null; mundo?: string | null; general?: boolean };

/** Un error anotado. Los repetidos se juntan y suman `veces`. */
export type ErrorAnotado = { id: number; creado: string; ultimo: string; nombre: string | null; origen: string; mensaje: string; detalle: string; version: string; veces: number };
