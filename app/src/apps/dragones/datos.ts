import { paletas } from "../../tema";
import type { DatosDeApp } from "../tipo";

export const APP: DatosDeApp = {
  clave: "dragones",
  nombre: "Dragones",
  nombreEntero: "Dragones",
  paleta: paletas.dnd,
  entrar: "dragones_entrar",
  conMundos: true,
  alSuscribir: {},
  textos: {
    canalDeAvisos: "Avisos de tus mundos",
    sinEntrar: "Este celular todavía no entró a ningún mundo.",
    sesionVencida: "La sesión de este celular venció. Pedile otro código a tu DM.",
    quienDaCodigos: "tu DM",
    invitarAvisos: "Enterate de las reuniones aunque tengas la app cerrada.",
    alAbrirElIcono: "Ahí ponés el código que te dio tu DM y listo.",
    errorDeNadie: "Alguien que ya no está en ningún mundo"
  }
};
