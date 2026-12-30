import { Platform } from "react-native";
import { DIRECCION_WEB } from "../../configuracion";
import { compartir } from "../../externo";

/** Manda la invitación al grupo. El código va después del # para que nunca llegue al servidor de la página. */
export async function compartirInvitacion(codigo: string) {
  const direccion = Platform.OS === "web" ? location.origin : DIRECCION_WEB;
  await compartir(direccion
    ? `Entrá a La Piedra Autista, la app del grupo:\n\n${direccion}/#i=${codigo}\n\nEn iPhone abrilo con Safari. Si tenés la app de Android, copiá este mensaje y pegalo al entrar. Es solo para nosotros: no lo pases afuera.`
    : `Código para entrar a La Piedra Autista, la app del grupo. Copiá este mensaje y pegalo al entrar:\n\n${codigo}\n\nEs solo para nosotros: no lo pases afuera.`, "Invitar al grupo");
}
