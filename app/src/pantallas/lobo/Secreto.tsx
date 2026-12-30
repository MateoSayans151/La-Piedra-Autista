import { useEffect, useState, type ReactNode } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { Chico, Texto } from "../../componentes/basicos";
import { ROLES, juntar } from "../../lobo/reglas";
import { paletaLobo as p } from "../../lobo/tema";
import type { Vista } from "../../lobo/tipos";
import { Emblema } from "./dibujos";
import { Titulo, nombreDe } from "./piezas";

/**
 * Lo secreto se ve solo mientras se mantiene apretado el botón. Así, a primera vista, todos los celulares son iguales y el de al lado
 * no se entera de nada. `Tapa` es la carta: va encima de lo que haya en la pantalla.
 */
export function BotonSecreto({ alCambiar }: { alCambiar: (viendo: boolean) => void }) {
  const [viendo, setViendo] = useState(false);
  const poner = (x: boolean) => { setViendo(x); alCambiar(x); };
  // Si la app se tapa con el dedo apoyado, el «soltar» no llega
  useEffect(() => { const s = AppState.addEventListener("change", () => poner(false)); return () => { s.remove(); alCambiar(false); }; }, []);
  return (
    <Pressable onPressIn={() => poner(true)} onPressOut={() => poner(false)} pressRetentionOffset={60} accessibilityRole="button"
      accessibilityLabel="Ver mi carta" accessibilityHint="Se ve mientras lo mantenés apretado" style={[e.boton, viendo && { backgroundColor: p.panelAlto }]}>
      <Texto letra="boton" color={p.acento} style={{ fontWeight: "700" }} numberOfLines={1}>{viendo ? "Soltá para taparla" : "Mantené apretado: tu carta"}</Texto>
    </Pressable>
  );
}

export function Carta({ vista: v }: { vista: Vista }) {
  const { rol } = v.yo;
  if (!rol) return <Tapa><Titulo>Estás mirando</Titulo><Texto>Entraste con la partida empezada. En la próxima te toca un rol.</Texto></Tapa>;
  const r = ROLES[rol];
  return (
    <Tapa>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Emblema rol={rol} tamano={72} />
        <View style={{ flex: 1 }}><Titulo tamano={34}>{r.nombre}</Titulo><Chico color={p.acento}>{r.bando}</Chico></View>
      </View>
      <Texto>{r.es}</Texto>
      <Novedades vista={v} />
      {v.sala.fase === "noche" && <Texto color={p.gris}>{r.noche}</Texto>}
      <Sabido vista={v} />
    </Tapa>
  );
}

const Dato = ({ children }: { children: ReactNode }) => <Text style={e.dato}>{children}</Text>;

/** Lo que se enteró esta noche. Todos los roles tienen algo para leer, así nadie se queda mirando más que otro. */
function Novedades({ vista: v }: { vista: Vista }) {
  const { nota } = v.yo;
  if (!nota) return null;
  const quien = nombreDe(v, nota.n);
  if (nota.n === null) return <Dato>{nota.que === "ataque" ? "Anoche la manada no atacó a nadie." : "Anoche no elegiste a nadie."}</Dato>;
  switch (nota.que) {
    case "mirada": return <Dato>{`${quien} ${nota.lobo ? "ES LOBO." : "no es lobo."}`}</Dato>;
    case "ataque": return <Dato>{`Anoche la manada fue por ${quien}.`}</Dato>;
    case "cuidado": return <Dato>{nota.n === v.yo.n ? "Anoche te cuidaste." : `Anoche cuidaste a ${quien}.`}</Dato>;
    case "vida": return <Dato>Anoche usaste la poción de vida.</Dato>;
    case "veneno": return <Dato>{`Anoche envenenaste a ${quien}.`}</Dato>;
    case "sospecha": return <Dato>{`Anoche sospechaste de ${quien}.`}</Dato>;
  }
}

/** Lo que este rol ya sabe */
function Sabido({ vista: v }: { vista: Vista }) {
  const { rol, lobos, vistos, vida, veneno, cuidado } = v.yo;
  if (rol === "lobo") {
    if (!lobos?.length) return <Dato>Sos el único lobo.</Dato>;
    if (v.sala.fase !== "noche") return <Dato>{`Tu manada: ${juntar(lobos.map(([n]) => nombreDe(v, n)))}.`}</Dato>;
    return <View style={{ gap: 6 }}>{lobos.map(([n, x]) => <Dato key={n}>{`${nombreDe(v, n)}, de tu manada${!v.jugadores.find(j => j.n === n)?.vivo ? ", ya no está." : x === null ? ", todavía no eligió." : x === 0 ? ", no va por nadie." : `, va por ${nombreDe(v, x)}.`}`}</Dato>)}</View>;
  }
  if (rol === "vidente" && vistos?.length) return <Dato>{`Ya viste a: ${vistos.map(([n, es]) => `${nombreDe(v, n)} (${es ? "lobo" : "no es lobo"})`).join(", ")}.`}</Dato>;
  if (rol === "medico" && v.sala.fase === "noche" && cuidado) return <Dato>{cuidado === v.yo.n ? "Anoche te cuidaste: hoy no podés repetir." : `Anoche cuidaste a ${nombreDe(v, cuidado)}: hoy no podés repetir.`}</Dato>;
  if (rol === "bruja") return <Dato>{vida && veneno ? "Te quedan las dos pociones." : vida ? "Te queda la poción de vida." : veneno ? "Te queda el veneno." : "Ya usaste las dos pociones."}</Dato>;
  return null;
}

function Tapa({ children }: { children: ReactNode }) {
  return <View style={e.tapa} pointerEvents="none"><View style={{ gap: 14 }}>{children}</View></View>;
}

const e = StyleSheet.create({
  boton: { minHeight: 52, borderRadius: 26, borderWidth: 2, borderColor: p.linea, alignItems: "center", justifyContent: "center", paddingHorizontal: 16, userSelect: "none" },
  tapa: { ...StyleSheet.absoluteFill, backgroundColor: p.fondo, padding: 22, paddingTop: 26 },
  dato: { color: p.texto, fontSize: 16, lineHeight: 23, fontWeight: "700", backgroundColor: p.panel, borderRadius: 10, overflow: "hidden", paddingHorizontal: 12, paddingVertical: 9 }
});
