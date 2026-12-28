import { useState } from "react";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { rpc } from "../../nube";
import type { Integrante } from "../../tipos";

export function EditarIntegrante({ integrante: i }: { integrante: Pick<Integrante, "id" | "nombre" | "sobre"> }) {
  const [nombre, setNombre] = useState(i.nombre);
  const [sobre, setSobre] = useState(i.sobre);
  return (
    <Formulario>
      <Campo nombre="Nombre o apodo" valor={nombre} alCambiar={setNombre} autoCapitalize="words" />
      <Campo nombre="Algo para contar (opcional)" valor={sobre} alCambiar={setSobre} lineas={3} />
      <Guardar texto="Guardar" listo={!!nombre.trim()} que={() => rpc("piedra_integrante_guardar", { p_id: i.id, p_nombre: nombre, p_sobre: sobre })} />
    </Formulario>
  );
}
