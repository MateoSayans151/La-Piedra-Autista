import { useState } from "react";
import { View } from "react-native";
import { hacer } from "../estado";
import { usePaleta } from "../tema";
import type { Contestacion, Respuesta } from "../tipos";
import { Boton, BotonBorde, Chico } from "./basicos";

/* La usan las juntadas y las reuniones de Dragones. */

const OPCIONES: [Respuesta, string][] = [["si", "Voy"], ["quizas", "Quizás"], ["no", "No puedo"]];

export function Asistencia({ mia, responder }: { mia: Respuesta | null; responder: (r: Respuesta) => Promise<unknown> }) {
  const [ocupado, setOcupado] = useState(false);
  const tocar = async (r: Respuesta) => { setOcupado(true); await hacer("asistencia", () => responder(r)); setOcupado(false); };
  return (
    <View style={{ flexDirection: "row", gap: 8, marginVertical: 4 }}>
      {OPCIONES.map(([valor, nombre]) => {
        const B = mia === valor ? Boton : BotonBorde;
        return <B key={valor} texto={nombre} apagado={ocupado} alTocar={() => tocar(valor)} style={{ flex: 1, height: 48, paddingHorizontal: 4 }} />;
      })}
    </View>
  );
}

export function Respuestas({ gente }: { gente: Contestacion[] }) {
  const p = usePaleta();
  const filas: [Respuesta | null, string, string][] = [["si", "Van", p.bien], ["quizas", "Quizás", p.talvez], ["no", "No pueden", p.mal], [null, "Sin responder", p.gris]];
  return filas.map(([valor, titulo, color]) => {
    const nombres = gente.filter(g => (g.respuesta ?? null) === valor).map(g => g.nombre);
    return nombres.length > 0 && <Chico key={titulo} color={color}>{`${titulo}: ${nombres.join(", ")}`}</Chico>;
  });
}
