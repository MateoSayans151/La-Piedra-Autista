import { APP } from "@app/datos";

/**
 * ┌──────────────────────────────────────────────────────────────────────────────────────────────┐
 * │ LA DIRECCIÓN DE LA VERSIÓN WEB DE CADA APP. Es el único lugar donde se escribe.              │
 * │ Ponerla cuando Vercel la dé, sin barra al final. Ej.: "https://dragones.vercel.app"          │
 * │ La app de Android la usa para armar el enlace de invitación; vacía, comparte solo el código. │
 * │ Al cambiarla hay que hacer de nuevo el APK de esa app.                                       │
 * │ La versión web no la necesita: usa la dirección en la que está abierta.                      │
 * └──────────────────────────────────────────────────────────────────────────────────────────────┘
 */
const DIRECCIONES = {
  piedra: "https://la-piedra-autista.vercel.app",
  dragones: "https://la-piedra-autista-dragones-web.vercel.app"
};
export const DIRECCION_WEB: string = DIRECCIONES[APP.clave];

/**
 * El proyecto de Supabase. La dirección y la llave son PÚBLICAS. No poner nunca acá la llave secreta.
 * Si cambia la dirección, cambiarla también en public/vercel.json (Content-Security-Policy; de ahí la toman las dos webs).
 */
export const SUPABASE = { url: "https://wncxcrzgjcevxtqcijev.supabase.co", llave: "sb_publishable_LBpjDxUzGQm0n8GaiHVPNA_jH99scXU" };
