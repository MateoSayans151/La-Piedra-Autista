import { useState } from "react";
import { Chico } from "../../componentes/basicos";
import { Borrar, Campo, Formulario, Guardar } from "../../componentes/formulario";
import { rpc } from "../../nube";
import type { Casa } from "../../tipos";

export function EditarCasa({ casa }: { casa: Casa | null }) {
  const [nombre, setNombre] = useState(casa?.nombre ?? "");
  const [direccion, setDireccion] = useState(casa?.direccion ?? "");
  const [notas, setNotas] = useState(casa?.notas ?? "");
  return (
    <Formulario>
      <Campo nombre="Nombre. Ej.: Lo de Beto" valor={nombre} alCambiar={setNombre} />
      <Campo nombre="Dirección, con la ciudad" valor={direccion} alCambiar={setDireccion} />
      <Campo nombre="Notas. Ej.: timbre 3B, entra auto" valor={notas} alCambiar={setNotas} lineas={2} />
      <Chico>La dirección la ve todo el grupo.</Chico>
      <Guardar texto="Guardar" listo={!!nombre.trim()} que={() => rpc("piedra_casa_guardar", { p_id: casa?.id ?? null, p_nombre: nombre, p_direccion: direccion, p_notas: notas })} />
      {casa && <Borrar texto="Borrar casa" pregunta={`¿Borrar ${casa.nombre}?`} detalle="Las juntadas que eran ahí conservan el nombre." que={() => rpc("piedra_casa_borrar", { p_id: casa.id })} />}
    </Formulario>
  );
}
