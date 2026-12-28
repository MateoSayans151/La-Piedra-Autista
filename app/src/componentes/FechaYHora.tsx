import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { View } from "react-native";
import { diaCorto, hora } from "../fechas";
import { BotonBorde } from "./basicos";

/** Dos botones que abren el calendario y el reloj de Android. La versión web está en FechaYHora.web.tsx. */
export function FechaYHora({ fecha, alCambiar }: { fecha: Date; alCambiar: (f: Date) => void }) {
  const abrir = (mode: "date" | "time") => DateTimePickerAndroid.open({ value: fecha, mode, is24Hour: true, onChange: (que, f) => { if (que.type === "set" && f) alCambiar(f); } });
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <BotonBorde ancho style={{ flex: 1 }} texto={diaCorto(fecha)} alTocar={() => abrir("date")} />
      <BotonBorde ancho style={{ flex: 1 }} texto={hora(fecha)} alTocar={() => abrir("time")} />
    </View>
  );
}
