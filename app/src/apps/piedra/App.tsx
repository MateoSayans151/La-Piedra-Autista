import { Armazon, Puerta } from "../../Armazon";
import { vigilarErrores } from "../../errores";
import { Unirse } from "../../pantallas/piedra/Unirse";
import { Entrada } from "./Entrada";
import { Navegacion } from "./Navegacion";

vigilarErrores();

/** La Piedra: la app del grupo. */
export default function App() {
  return <Armazon entrada={<Entrada />}><Puerta adentro={<Navegacion />} afuera={<Unirse />} /></Armazon>;
}
