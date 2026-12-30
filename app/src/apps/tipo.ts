import type { Paleta } from "../tema";

/**
 * Lo que cambia entre La Piedra y Dragones en el código que comparten. Los valores están en piedra/datos.ts y dragones/datos.ts.
 * Las dos carpetas tienen que tener los mismos archivos y exportar lo mismo: `npm run tipos` revisa las dos.
 */
export type DatosDeApp = {
  /** Con esto empiezan sus funciones en la base (piedra_perfil, dragones_perfil…) y lo que guarda en el celular. */
  clave: "piedra" | "dragones";
  nombre: string;
  nombreEntero: string;
  paleta: Paleta;
  /** La función de la base que recibe un código. */
  entrar: string;
  /** Si tiene mundos de D&D. La Piedra además borra lo que hayan dejado las versiones que sí los tenían. */
  conMundos: boolean;
  /** Lo que se le agrega al suscribirse a los avisos web. */
  alSuscribir: Record<string, unknown>;
  textos: {
    canalDeAvisos: string;
    sinEntrar: string;
    sesionVencida: string;
    /** «…un código que te da quien administra el grupo». */
    quienDaCodigos: string;
    invitarAvisos: string;
    alAbrirElIcono: string;
    errorDeNadie: string;
  };
};
