import { APP } from "@app/datos";
import { Platform } from "react-native";
import { DIRECCION_WEB } from "../../configuracion";
import { compartir } from "../../externo";

/** Manda el código de un jugador, con el enlace a la web si ya existe. El código va después del # para que nunca llegue al servidor de la página. */
export async function compartirAcceso(codigo: string, quien: string, mundo: string) {
  const direccion = Platform.OS === "web" ? location.origin : DIRECCION_WEB;
  const legible = codigo.match(/.{1,4}/g)?.join("-") ?? codigo;
  await compartir(`${quien}, este es tu código para entrar a ${mundo} en ${APP.nombre}:\n\n${legible}\n\n`
    + (direccion ? `En iPhone abrí este enlace con Safari:\n${direccion}/#i=${codigo}\n\nSi tenés la app de Android, copiá` : "Copiá")
    + " este mensaje y pegalo al entrar. Sirve una sola vez y es solo para vos.", "Mandar el código");
}
