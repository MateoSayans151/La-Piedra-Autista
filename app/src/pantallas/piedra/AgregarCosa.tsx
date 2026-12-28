import { useState } from "react";
import { Casilla } from "../../componentes/basicos";
import { Dialogo } from "../../componentes/dialogos";
import { Campo } from "../../componentes/formulario";
import { actualizar, hacer } from "../../estado";
import { rpc } from "../../nube";
import type { TipoCosa } from "../../tipos";

/** Anota algo para una juntada. Si es un juego, `juego` es su id. */
export const agregarCosa = (juntada: string, tipo: TipoCosa, texto: string, juego: string | null, loLlevo: boolean) =>
  hacer("cosas de la juntada", async () => {
    await rpc("piedra_cosa_agregar", { p_juntada: juntada, p_tipo: tipo, p_texto: texto, p_juego: juego, p_lo_llevo: loLlevo });
    actualizar();
  });

const TEXTOS = {
  bebida: ["¿Qué se toma?", "Ej.: Coca, fernet, 2 litros"],
  comida: ["¿Qué se come?", "Ej.: pizzas, 3 docenas"],
  otro: ["¿Qué hace falta?", "Ej.: hielo, sillas, parlante"]
};

export function AgregarCosa({ juntada, tipo, alCerrar }: { juntada: string; tipo: Exclude<TipoCosa, "juego">; alCerrar: () => void }) {
  const [texto, setTexto] = useState("");
  const [mio, setMio] = useState(true);
  const [titulo, ejemplo] = TEXTOS[tipo];
  return (
    <Dialogo titulo={titulo} alCerrar={alCerrar} si={{ texto: "Agregar", apagado: !texto.trim(), alTocar: () => { alCerrar(); void agregarCosa(juntada, tipo, texto, null, mio); } }}>
      <Campo nombre={ejemplo} valor={texto} alCambiar={setTexto} />
      <Casilla texto="Lo llevo yo" valor={mio} alCambiar={setMio} />
    </Dialogo>
  );
}
