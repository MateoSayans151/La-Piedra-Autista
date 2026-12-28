/**
 * ┌──────────────────────────────────────────────────────────────────────────────────────────────┐
 * │ LA DIRECCIÓN DE LA VERSIÓN WEB. Es el único lugar donde se escribe.                          │
 * │ Ponerla cuando Vercel la dé, sin barra al final. Ej.: "https://la-piedra.vercel.app"         │
 * │ La app de Android la usa para armar el enlace de invitación; vacía, comparte solo el código. │
 * │ La versión web no la necesita: usa la dirección en la que está abierta.                      │
 * └──────────────────────────────────────────────────────────────────────────────────────────────┘
 */
export const DIRECCION_WEB: string = "https://la-piedra-autista.vercel.app";

/**
 * El proyecto de Supabase. La dirección y la llave son PÚBLICAS. No poner nunca acá la llave secreta.
 * Si cambia la dirección, cambiarla también en public/vercel.json (Content-Security-Policy).
 */
export const SUPABASE = { url: "https://wncxcrzgjcevxtqcijev.supabase.co", llave: "sb_publishable_LBpjDxUzGQm0n8GaiHVPNA_jH99scXU" };
