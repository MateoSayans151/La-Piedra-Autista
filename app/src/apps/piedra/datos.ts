import { paletas } from "../../tema";
import type { DatosDeApp } from "../tipo";

export const APP: DatosDeApp = {
  clave: "piedra",
  nombre: "La Piedra",
  nombreEntero: "La Piedra Autista",
  paleta: paletas.piedra,
  entrar: "piedra_unirse",
  conMundos: false,
  alSuscribir: { p_sin_dnd: true },
  textos: {
    canalDeAvisos: "Avisos del grupo",
    sinEntrar: "Este celular no está unido al grupo.",
    sesionVencida: "La sesión de este celular venció. Pedí otra invitación.",
    quienDaCodigos: "quien administra el grupo",
    invitarAvisos: "Enterate de las juntadas aunque tengas la app cerrada.",
    alAbrirElIcono: "Ahí ponés tu nombre y listo.",
    errorDeNadie: "Alguien que no está en el grupo"
  }
};
