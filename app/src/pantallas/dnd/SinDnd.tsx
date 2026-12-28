import { useState } from "react";
import { Boton, Texto } from "../../componentes/basicos";
import { Campo, Formulario } from "../../componentes/formulario";
import { actualizar, guardarYo, hacer } from "../../estado";
import { entrarADnd } from "../../nube";
import { usePaleta } from "../../tema";

/** Lo único que pide código: la partida de D&D. */
export function SinDnd() {
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const entrar = async () => {
    setOcupado(true);
    if (await hacer("entrar a D&D", async () => guardarYo(await entrarADnd(codigo)))) actualizar(); else setOcupado(false);
  };
  return (
    <Formulario centrado>
      <Texto letra="enorme">Entrar a la partida</Texto>
      <Texto color={usePaleta().gris}>Poné el código que te dio el DM. Se pide una sola vez.</Texto>
      <Campo nombre="Código de D&D" valor={codigo} alCambiar={setCodigo} autoCapitalize="characters" autoCorrect={false} />
      <Boton ancho texto={ocupado ? "Entrando…" : "Entrar a la partida"} apagado={!codigo.trim() || ocupado} alTocar={entrar} />
    </Formulario>
  );
}
