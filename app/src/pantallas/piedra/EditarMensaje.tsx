import { useState } from "react";
import { Chico } from "../../componentes/basicos";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { avisar } from "../../estado";
import { rpc } from "../../nube";

const MAXIMO = 300;   // el mismo límite que controla la base

/** Escribirle al grupo: a los demás les llega como notificación. */
export function EditarMensaje() {
  const [texto, setTexto] = useState("");
  const mandar = async () => {
    await rpc("piedra_mensaje_mandar", { p_texto: texto });
    avisar("Listo. A los demás les llega el aviso.");
  };
  return (
    <Formulario>
      <Campo nombre="¿Qué les querés avisar?" valor={texto} alCambiar={setTexto} lineas={5} maxLength={MAXIMO} autoFocus />
      <Chico style={{ textAlign: "right" }}>{`${texto.length}/${MAXIMO}`}</Chico>
      <Guardar texto="Mandar a todos" listo={!!texto.trim()} que={mandar} />
      <Chico>A quien tenga la app cerrada le puede tardar 15 minutos o más.</Chico>
    </Formulario>
  );
}
