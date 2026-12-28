import { Text, View } from "react-native";
import { usePaleta } from "../tema";
import { Subtitulo, Texto } from "./basicos";

/** Convierte **negritas** y *cursivas*. */
function conFormato(t: string) {
  return t.split("**").flatMap((parte, i) => {
    if (i % 2 === 1) return <Text key={i} style={{ fontWeight: "700" }}>{parte}</Text>;
    const trozos = parte.split("*");
    if (trozos.length % 2 === 0) return parte;   // hay un asterisco suelto: se deja como está
    return trozos.map((s, j) => j % 2 === 1 ? <Text key={`${i}-${j}`} style={{ fontStyle: "italic" }}>{s}</Text> : s);
  });
}

/** Texto con títulos «#», listas y negritas. Se puede seleccionar y copiar. */
export function TextoRico({ texto }: { texto: string }) {
  const p = usePaleta();
  return (
    <View style={{ gap: 6 }}>
      {texto.split("\n").map(l => l.trim()).filter(Boolean).map((l, i) => {
        if (l.startsWith("#")) return <Subtitulo key={i}>{l.replace(/^#+/, "").trim().replaceAll("**", "")}</Subtitulo>;
        if (l.startsWith("- ") || l.startsWith("* ")) return (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}><Texto color={p.acento}>•</Texto><Texto selectable style={{ flex: 1 }}>{conFormato(l.slice(2).trim())}</Texto></View>
        );
        return <Texto key={i} selectable>{conFormato(l)}</Texto>;
      })}
    </View>
  );
}
