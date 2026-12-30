/** Lo que devuelven las funciones de 8-arcade.sql. */

export type JuegoPartida = "reflejos" | "viborita" | "apilar";
export type JuegoArcade = JuegoPartida | "trivia";

export type PuestoJuego = { nombre: string; puntaje: number; puesto: number; yo: boolean };
export type PuestoGeneral = { nombre: string; puntos: number; primeros: number; puesto: number; yo: boolean };
/** El ganador de una semana. Son varios si empataron en todo. */
export type Campeon = { desde: string; hasta: string; nombres: string[]; puntos: number; yo: boolean };
export type InicioArcade = {
  desde: string; hasta: string; juegos: Partial<Record<JuegoArcade, PuestoJuego[]>>; general: PuestoGeneral[]; campeones: Campeon[]; trivia_hechas: number;
};

/** Cómo quedé después de una partida. `record`: mejoré mi marca de la semana. */
export type ResultadoArcade = {
  puntaje: number; mejor: number | null; puesto: number | null; record: boolean; jugadores: number; primero: { nombre: string; puntaje: number; yo: boolean } | null;
};

export type PreguntaTrivia = { dia: string; orden: number; tema: string; pregunta: string; opciones: string[]; queda: number };
/** Una pregunta que ya contesté: recién acá viene la correcta. `elegida` es null si se acabó el tiempo. */
export type RespuestaTrivia = { orden: number; tema: string; pregunta: string; opciones: string[]; elegida: string | null; correcta: string; puntos: number; resultado?: ResultadoArcade };
export type EstadoTrivia = { dia: string; empezada: boolean; hechas: RespuestaTrivia[] };
