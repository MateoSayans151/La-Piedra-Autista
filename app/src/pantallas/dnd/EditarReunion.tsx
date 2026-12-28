import { useState } from "react";
import { Chico } from "../../componentes/basicos";
import { FechaYHora } from "../../componentes/FechaYHora";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { avisar, verEstado } from "../../estado";
import { enUnaSemana, momento } from "../../fechas";
import { rpc } from "../../nube";
import type { Reunion } from "../../tipos";

export function EditarReunion({ reunion: r }: { reunion: Reunion | null }) {
  const [titulo, setTitulo] = useState(r?.titulo ?? "");
  const [fecha, setFecha] = useState(() => r ? momento(r.fecha) : enUnaSemana(20));
  const [lugar, setLugar] = useState(r?.lugar ?? "");
  const [notas, setNotas] = useState(r?.notas ?? "");
  const guardar = async () => {
    await rpc("krabor_reunion_guardar", { p_id: r?.id ?? null, p_titulo: titulo, p_fecha: fecha.toISOString(), p_lugar: lugar, p_notas: notas, p_mundo: verEstado().mundo });
    avisar(r ? "Reunión actualizada." : "Reunión propuesta. A los demás les llega el aviso.");
  };
  return (
    <Formulario>
      <Campo nombre="Título" valor={titulo} alCambiar={setTitulo} />
      <FechaYHora fecha={fecha} alCambiar={setFecha} />
      <Campo nombre="Lugar (opcional)" valor={lugar} alCambiar={setLugar} />
      <Campo nombre="Notas (opcional)" valor={notas} alCambiar={setNotas} lineas={3} />
      {r && <Chico>Si cambiás la fecha, se vuelve a preguntar a todos si pueden.</Chico>}
      <Guardar texto={r ? "Guardar" : "Proponer y avisar a todos"} listo={!!titulo.trim()} que={guardar} />
    </Formulario>
  );
}
