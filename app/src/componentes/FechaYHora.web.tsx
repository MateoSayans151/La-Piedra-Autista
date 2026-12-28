import type { ChangeEvent, CSSProperties } from "react";
import { View } from "react-native";
import { diaCorto, hora } from "../fechas";
import { usePaleta } from "../tema";

const dos = (n: number) => String(n).padStart(2, "0");
const dia = (f: Date) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`;

/** Dos botones que abren el calendario y el reloj del navegador: en iPhone, las rueditas de siempre. */
export function FechaYHora({ fecha, alCambiar }: { fecha: Date; alCambiar: (f: Date) => void }) {
  const poner = (d: string, h: string) => {
    const f = new Date(`${d}T${h}`);
    if (!isNaN(f.getTime())) alCambiar(f);   // si tocan «Borrar» en el calendario, queda la fecha que estaba
  };
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Selector tipo="date" nombre="Día" texto={diaCorto(fecha)} valor={dia(fecha)} alCambiar={d => poner(d, hora(fecha))} />
      <Selector tipo="time" nombre="Hora" texto={hora(fecha)} valor={hora(fecha)} alCambiar={h => poner(dia(fecha), h)} />
    </View>
  );
}

/** El campo del navegador va invisible encima de nuestro texto: así la fecha se lee igual que en el resto de la app, en castellano. */
function Selector({ tipo, nombre, texto, valor, alCambiar }: { tipo: "date" | "time"; nombre: string; texto: string; valor: string; alCambiar: (v: string) => void }) {
  const p = usePaleta();
  return (
    <label style={{ ...e.boton, borderColor: p.linea, color: p.acento }}>
      {texto}
      <input className="selector" type={tipo} required aria-label={`${nombre}: ${texto}`} value={valor} onChange={(x: ChangeEvent<HTMLInputElement>) => alCambiar(x.target.value)}
        onClick={x => { try { x.currentTarget.showPicker(); } catch { /* el navegador lo abre solo */ } }} style={e.campo} />
    </label>
  );
}

const e = {
  boton: {
    position: "relative", flex: 1, height: 52, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderStyle: "solid", borderRadius: 26, fontFamily: "system-ui, sans-serif", fontSize: 14, fontWeight: 500
  },
  campo: { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, margin: 0, padding: 0, border: 0, fontSize: 16, cursor: "pointer" }
} satisfies Record<string, CSSProperties>;
