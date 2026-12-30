/** Lo que manda la base en Hombre Lobo (supabase/9-lobo.sql, función `lobo_ver`). Cada celular recibe solo lo que esa persona puede saber. */

export type Rol = "aldeano" | "lobo" | "vidente" | "medico" | "cazador" | "bruja" | "bufon";
export type Fase = "espera" | "reparto" | "noche" | "amanecer" | "debate" | "votacion" | "resultado" | "cazador" | "tiro" | "final";
export type Ganador = "pueblo" | "lobos" | "bufon" | "nadie";
/** Cuántos hay de cada rol. Es público: lo secreto es quién tiene cada uno. */
export type Reparto = Partial<Record<Rol, number>>;

export type Jugador = {
  n: number; nombre: string; invitado: boolean; vivo: boolean; esta: boolean; conectado: boolean;
  juega: boolean;   // false = llegó con la partida empezada y mira
  rol?: Rol;        // solo si ya se puede saber
};
/** Un voto: quién y a quién (0 = a nadie). */
export type Voto = [number, number];

/** Lo que vio todo el pueblo. */
export type Hecho =
  | { que: "noche"; r: number; muertos: number[] }
  | { que: "voto"; r: number; n: number; empate: boolean; votos: Voto[] }
  | { que: "tiro"; r: number; de: number; n: number }
  | { que: "salio"; r: number; n: number };

/** Lo que pasó de verdad cada noche. Llega al final de la partida. */
export type Noche = {
  r: number; ataque: number | null; lobos: Voto[]; medico: number | null; mirada: number | null; es_lobo: boolean | null;
  vida: boolean; veneno: number | null; muertos: number[]; sospechas: Voto[];
};

export type Vista = {
  sala: {
    codigo: string; entro: string; fase: Fase; paso: number; ronda: number; partida: number; anfitrion: number;
    desde: number; hasta: number | null; resta: number | null;   // `resta`: en pausa, los segundos que quedaban
    roles: Reparto | null; seg_noche: number; seg_debate: number; seg_voto: number; revelar: boolean; muertos_ven: boolean;
  };
  jugadores: Jugador[];
  yo: {
    n: number; eleccion: number | null; listo: boolean; rol?: Rol;
    lobos?: [number, number | null][] | null;   // mi manada, y a quién apunta cada uno
    vistos?: [number, boolean][];               // lo que averiguó la vidente
    cuidado?: number | null;                    // a quién cuidó el médico la noche anterior
    vida?: boolean; veneno?: boolean;           // las pociones que le quedan a la bruja
    nota?: { que: "sospecha" | "ataque" | "mirada" | "cuidado" | "vida" | "veneno"; n: number | null; lobo?: boolean | null } | null;
  };
  cronica: Hecho[];
  listos?: number;
  cazador?: number;
  historia?: Noche[];
  ganador?: Ganador | null;   // null = la cortó el anfitrión
};

/** `d` falta si no cambió nada desde la huella que se mandó. `afuera`: no estoy en ninguna sala. */
export type Respuesta = { t: number; v?: string; d?: Vista; afuera?: "nada" | "echado"; error?: string; codigo?: boolean; apodo?: boolean };
export type Ajustes = Partial<Pick<Vista["sala"], "roles" | "seg_noche" | "seg_debate" | "seg_voto" | "revelar" | "muertos_ven">>;
export type Puntaje = { id: string; nombre: string; yo: boolean; partidas: number; ganadas: number };
