import { Armazon, Puerta } from "../../Armazon";
import { vigilarErrores } from "../../errores";
import { useEstado } from "../../estado";
import { useEnlaceLobo } from "../../lobo/telefono";
import { paletaLobo } from "../../lobo/tema";
import { EnlaceLobo } from "../../pantallas/lobo";
import { Unirse } from "../../pantallas/piedra/Unirse";
import { Entrada } from "./Entrada";
import { Navegacion } from "./Navegacion";

vigilarErrores();

/** La Piedra: la app del grupo. */
export default function App() {
  const salaLobo = useEnlaceLobo();   // abrieron el enlace de una sala: va directo al juego, sin pasar por el grupo
  const enLobo = useEstado(e => e.yo !== null && e.pila.at(-1)?.tipo === "lobo");
  return (
    <Armazon paleta={salaLobo || enLobo ? paletaLobo : undefined} entrada={!salaLobo && <Entrada />}>
      <Puerta adentro={<Navegacion />} afuera={<Unirse />} directo={salaLobo ? <EnlaceLobo codigo={salaLobo} /> : undefined} />
    </Armazon>
  );
}
