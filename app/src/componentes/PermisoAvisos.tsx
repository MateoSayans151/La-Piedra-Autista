import { bateriaFrenada, pedirBateria } from "../avisos";
import { useEstado } from "../estado";
import { BotonTexto, Tarjeta, Texto } from "./basicos";

/** Pide permiso para que el ahorro de batería no frene los avisos. Desaparece cuando ya está dado. */
export function PermisoAvisos() {
  useEstado(e => e.version);   // vuelve a mirar cuando se regresa a la app
  if (!bateriaFrenada()) return null;
  return (
    <Tarjeta>
      <Texto>Para que te lleguen los avisos con la app cerrada, dejala funcionar en segundo plano.</Texto>
      <BotonTexto texto="Permitir" alTocar={pedirBateria} />
    </Tarjeta>
  );
}
