import { Linking, Platform, Share } from "react-native";
import { DIRECCION_WEB } from "./configuracion";
import { avisar, cambiar } from "./estado";

/* Lo que abre otras apps del celular. */

/** Los únicos enlaces que se abren. La base controla lo mismo en `piedra_al_revisar_mapa`. */
const DOMINIO = "(com(\\.[a-z]{2})?|co\\.[a-z]{2}|[a-z]{2})";
const ENLACE = new RegExp(`https://((www\\.)?google\\.${DOMINIO}/maps([/?#]\\S*)?|maps\\.google\\.${DOMINIO}(/\\S*)?|maps\\.app\\.goo\\.gl/\\S+|goo\\.gl/maps/\\S+)(?=\\s|$)`);

/** Google Maps comparte el nombre del lugar junto con el enlace: se queda solo con el enlace. */
export const limpiarMapa = (texto: string) => texto.match(ENLACE)?.[0] ?? texto.trim();

/** Abre el enlace de Google Maps o, si es una dirección, la busca en la app de mapas. */
export async function abrirMapa(direccion: string) {
  if (direccion.match(ENLACE)?.[0] === direccion) {
    try { await Linking.openURL(direccion); } catch { avisar("No se pudo abrir el mapa."); }
    return;
  }
  const q = encodeURIComponent(direccion);
  const enGoogle = `https://www.google.com/maps/search/?api=1&query=${q}`;
  try { await Linking.openURL(Platform.OS === "web" ? enGoogle : `geo:0,0?q=${q}`); }
  catch {
    try { await Linking.openURL(enGoogle); }
    catch { avisar("No encontré una app de mapas."); }
  }
}

/** Abre el menú de compartir del celular. Si el navegador no lo tiene o no lo deja abrir, muestra el texto para copiarlo. */
export async function compartir(texto: string, titulo: string) {
  if (Platform.OS !== "web") { await Share.share({ message: texto }, { dialogTitle: titulo }); return; }
  try { await navigator.share({ text: texto }); }
  catch (e) { if (!(e instanceof Error && e.name === "AbortError")) cambiar({ paraCopiar: texto }); }   // AbortError: se arrepintió
}

/** Manda un código por WhatsApp o lo que se elija. */
export async function compartirCodigo(mensaje: string, codigo: string) {
  const legible = codigo.match(/.{1,4}/g)?.join("-") ?? codigo;
  await compartir(`${mensaje}\n\n${legible}\n\nSirve una sola vez.`, "Mandar el código");
}

/** Manda la invitación al grupo. El código va después del # para que nunca llegue al servidor de la página. */
export async function compartirInvitacion(codigo: string) {
  const direccion = Platform.OS === "web" ? location.origin : DIRECCION_WEB;
  await compartir(direccion
    ? `Entrá a La Piedra Autista, la app del grupo:\n\n${direccion}/#i=${codigo}\n\nEn iPhone abrilo con Safari. Si tenés la app de Android, copiá este mensaje y pegalo al entrar. Es solo para nosotros: no lo pases afuera.`
    : `Código para entrar a La Piedra Autista, la app del grupo. Copiá este mensaje y pegalo al entrar:\n\n${codigo}\n\nEs solo para nosotros: no lo pases afuera.`, "Invitar al grupo");
}
