import { View } from "react-native";
import { Chico } from "./basicos";
import { Campo } from "./formulario";
import { plata, porCadaUno, soloNumeros } from "./plata";

export type Montos = { total: string; cada: string };
export const enNumeros = ({ total, cada }: Montos) => ({ total: Number(total) || null, porPersona: Number(cada) || null });

/** Costo de la cancha y cuánto paga cada uno. Al poner el total completa lo de cada uno, salvo que se haya escrito otra cosa. */
export function CamposPlata({ valor: v, lado, alCambiar }: { valor: Montos; lado: number; alCambiar: (m: Montos) => void }) {
  const sugerido = (total: string) => Number(total) ? String(porCadaUno(Number(total), lado)) : "";
  const cambiarTotal = (t: string) => {
    const total = soloNumeros(t);
    alCambiar({ total, cada: v.cada === "" || v.cada === sugerido(v.total) ? sugerido(total) : v.cada });
  };
  const s = sugerido(v.total);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Campo style={{ flex: 1 }} nombre="Total (opcional)" valor={v.total} alCambiar={cambiarTotal} keyboardType="number-pad" />
        <Campo style={{ flex: 1 }} nombre="Paga cada uno" valor={v.cada} alCambiar={t => alCambiar({ ...v, cada: soloNumeros(t) })} keyboardType="number-pad" />
      </View>
      {s !== "" && <Chico>{`Entre ${lado * 2} son ${plata(Number(s))} cada uno.`}</Chico>}
    </View>
  );
}
