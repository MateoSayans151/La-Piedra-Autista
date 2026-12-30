import { useEffect } from "react";
import PiedraNativo from "../../modules/piedra-nativo";
import { DIRECCION_WEB } from "../configuracion";

/** Lo que cambia entre Android y la web. telefono.web.ts tiene que exportar lo mismo. */

/** El código de sala que vino en la dirección (…/#lobo=ABC234), o "" si no hay. Solo pasa en la web. */
export const useEnlaceLobo = () => "";
/** Saca el código de la dirección, para volver a la app. */
export function soltarEnlace() {}
/** Dónde se abre el enlace para compartir. */
export const direccionWeb = () => DIRECCION_WEB;

/** Mientras se juega, la pantalla no se apaga. */
export function usePantallaEncendida(encendida: boolean) {
  useEffect(() => {
    if (!encendida) return;
    PiedraNativo.pantallaEncendida?.(true);
    return () => PiedraNativo.pantallaEncendida?.(false);
  }, [encendida]);
}
