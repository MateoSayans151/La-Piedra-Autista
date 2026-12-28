import PiedraNativo from "../modules/piedra-nativo";
import type { Paleta } from "./tema";

/**
 * Lo que solo hace falta en la versión web. En el celular casi nada de esto hace algo: lo de verdad está en navegador.web.ts,
 * que tiene que exportar lo mismo que este archivo.
 */

/** iPhone o iPad, instalada o no. */
export const esIphone = false;
/** iPhone o iPad con la página abierta en el navegador, sin instalar. */
export const enSafariDeIphone = false;
/** Android con la página abierta en el navegador, sin instalar. */
export const enNavegadorDeAndroid = false;

/** La invitación que vino en la dirección (…/#i=código), o "" si no hay. */
export function useInvitacion(): string { return ""; }
/** Saca la invitación de la dirección, cuando ya se usó. */
export function olvidarInvitacion() {}
/** La dirección de la página, con la invitación si la tiene. */
export const direccionActual = () => "";
/** Copia un texto. Devuelve si se pudo. */
export async function copiar(texto: string) {
  try { PiedraNativo.copiar(texto); return true; } catch { return false; }
}

/** Hace que el botón o el gesto de atrás del navegador vuelva de pantalla. En Android lo hace BackHandler. */
export function useHistorial(_nivel: number, _atras: () => boolean) {}
/** Pinta con los colores de la app lo que la rodea. */
export function useMarco(_paleta: Paleta) {}
/** Avisa cuando otra pestaña cambió lo guardado con esa clave. */
export function alCambiarEnOtraPestana(_clave: string, _hacer: () => void) {}
