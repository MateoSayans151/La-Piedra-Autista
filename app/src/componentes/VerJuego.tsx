import { ScrollView } from "react-native";
import { ir } from "../estado";
import { usePaleta } from "../tema";
import type { Juego } from "../tipos";
import { Chico, Texto } from "./basicos";
import { Dialogo } from "./dialogos";
import { FotoGrande } from "./FotoJuego";
import { useFoto } from "./foto";

/** "3 a 5 jugadores · 90 min" */
export function datosDe(g: Juego): string {
  return [jugadores(g), g.minutos === null ? "" : `${g.minutos} min`].filter(Boolean).join(" · ");
}
function jugadores({ minimo: a, maximo: b }: Juego): string {
  if (a === null && b === null) return "";
  if (a === b) return `${a} jugadores`;
  return b === null ? `desde ${a} jugadores` : a === null ? `hasta ${b} jugadores` : `${a} a ${b} jugadores`;
}
export const sirvePara = (g: Juego, cuantos: number) => cuantos >= (g.minimo ?? 1) && cuantos <= (g.maximo ?? 99);

/** Todo sobre un juego, con la foto en grande. */
export function VerJuego({ juego: g, alCerrar }: { juego: Juego; alCerrar: () => void }) {
  const p = usePaleta();
  const foto = useFoto(g.id, g.foto);
  const datos = datosDe(g);
  return (
    <Dialogo titulo={g.nombre} alCerrar={alCerrar} si={g.editable ? { texto: "Editar", alTocar: () => { alCerrar(); ir({ tipo: "editarJuego", juego: g }); } } : undefined}>
      <ScrollView contentContainerStyle={{ gap: 10 }}>
        {foto && <FotoGrande base64={foto} nombre={g.nombre} />}
        {!!datos && <Texto fuerte>{datos}</Texto>}
        {g.descripcion ? <Texto>{g.descripcion}</Texto> : <Texto color={p.gris}>Todavía no tiene descripción.</Texto>}
        {!!g.notas && <Texto color={p.gris}>{g.notas}</Texto>}
        <Chico color={p.acento}>{g.mio ? "Es tuyo" : `Lo tiene ${g.duenio}`}</Chico>
      </ScrollView>
    </Dialogo>
  );
}
