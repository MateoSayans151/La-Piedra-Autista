import { avisar, cambiar, useEstado } from "../estado";
import { copiar } from "../navegador";
import { usePaleta } from "../tema";
import { Chico, Texto } from "./basicos";
import { Dialogo } from "./dialogos";

/** Cuando el navegador no puede compartir, muestra el texto para copiarlo a mano. */
export function ParaCopiar() {
  const texto = useEstado(e => e.paraCopiar);
  const p = usePaleta();
  if (texto === null) return null;
  const cerrar = () => cambiar({ paraCopiar: null });
  return (
    <Dialogo titulo="Copialo y mandalo" alCerrar={cerrar}
      si={{ texto: "Copiar", alTocar: async () => { if (await copiar(texto)) { cerrar(); avisar("Copiado."); } else avisar("No se pudo copiar. Mantené apretado el texto."); } }}>
      <Chico>Este navegador no tiene el menú de compartir.</Chico>
      <Texto selectable style={{ backgroundColor: p.panelAlto, borderRadius: 10, overflow: "hidden", padding: 12 }}>{texto}</Texto>
    </Dialogo>
  );
}
