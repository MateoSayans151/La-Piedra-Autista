import { useState } from "react";
import { Boton, Texto } from "../../componentes/basicos";
import { Campo, Formulario } from "../../componentes/formulario";
import { abrirMundo, actualizar, guardarYo, hacer, verEstado } from "../../estado";
import { entrarADnd } from "../../nube";
import { usePaleta } from "../../tema";

/** Lo único que pide código: los mundos de D&D. Se ve al no tener ninguno, y también para sumar otro. */
export function SinDnd() {
  const [codigo, setCodigo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const entrar = async () => {
    setOcupado(true);
    const antes = verEstado().yo?.mundos ?? [];
    const listo = await hacer("entrar a D&D", async () => guardarYo(await entrarADnd(codigo)));
    if (!listo) return setOcupado(false);
    const nuevo = verEstado().yo?.mundos?.find(m => !antes.some(a => a.id === m.id && a.miembro === m.miembro));
    abrirMundo(nuevo?.id ?? null);
    actualizar();
  };
  return (
    <Formulario centrado>
      <Texto letra="enorme">Entrar a la partida</Texto>
      <Texto color={usePaleta().gris}>Poné el código que te dio el DM. Se pide una sola vez por cada mundo.</Texto>
      <Campo nombre="Código de D&D" valor={codigo} alCambiar={setCodigo} autoCapitalize="characters" autoCorrect={false} />
      <Boton ancho texto={ocupado ? "Entrando…" : "Entrar a la partida"} apagado={!codigo.trim() || ocupado} alTocar={entrar} />
    </Formulario>
  );
}
