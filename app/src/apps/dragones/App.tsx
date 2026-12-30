import { Armazon, Puerta } from "../../Armazon";
import { vigilarErrores } from "../../errores";
import { Bienvenida } from "../../pantallas/dnd/Entrar";
import { Entrada } from "./Entrada";
import { Navegacion } from "./Navegacion";

vigilarErrores();

/** Dragones: los mundos de D&D. */
export default function App() {
  return <Armazon entrada={<Entrada />}><Puerta adentro={<Navegacion />} afuera={<Bienvenida />} /></Armazon>;
}
