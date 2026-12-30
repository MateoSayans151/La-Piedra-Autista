import { ScrollView, View } from "react-native";
import { Boton, Chico, Texto } from "../../componentes/basicos";
import { gano, juntar, ROLES } from "../../lobo/reglas";
import { paletaLobo as p } from "../../lobo/tema";
import type { Vista } from "../../lobo/tipos";
import type { Sala } from "../../lobo/useSala";
import { Emblema } from "./dibujos";
import { Panel, Renglon, Titulo, nombreDe } from "./piezas";

const QUIEN = { pueblo: "Ganó el pueblo", lobos: "Ganaron los lobos", bufon: "Ganó el bufón", nadie: "Empate" };

/** Se dan vuelta todas las cartas y se cuenta qué pasó de verdad. */
export function Final({ sala, vista: v }: { sala: Sala; vista: Vista }) {
  const mando = v.sala.anfitrion === v.yo.n, g = v.ganador ?? null, n = (x: number | null) => nombreDe(v, x);
  const jugaron = v.jugadores.filter(j => j.rol).sort((a, b) => Number(b.rol === "lobo") - Number(a.rol === "lobo") || a.n - b.n);
  const yo = v.yo.rol, gane = !!g && !!yo && gano(yo, g) && v.jugadores.some(j => j.n === v.yo.n && j.esta);

  // Mejor olfato: quién marcó más lobos de noche sin tener poderes
  const lobos = new Set(jugaron.filter(j => j.rol === "lobo").map(j => j.n)), aciertos = new Map<number, number>();
  for (const x of v.historia ?? []) for (const [de, a] of x.sospechas) if (lobos.has(a)) aciertos.set(de, (aciertos.get(de) ?? 0) + 1);
  const mejor = Math.max(0, ...aciertos.values()), olfato = [...aciertos].filter(([, c]) => c === mejor).map(([x]) => n(x));

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Titulo tamano={36}>{g ? QUIEN[g] : "La partida se cortó"}</Titulo>
          <Texto color={p.gris}>{!g ? "No cuenta para nadie." : g === "nadie" ? (v.jugadores.some(j => j.vivo) ? "Pasaron tres rondas sin que muriera nadie." : "No quedó nadie para contarlo.") : !yo ? "La miraste de afuera." : gane ? "Ganaste." : "Esta vez, perdiste."}</Texto>
        </View>
        <View style={{ gap: 8 }}>
          {jugaron.map(j => (
            <View key={j.n} style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: p.panel, borderRadius: 12, padding: 10, borderWidth: 2, borderColor: g && gano(j.rol!, g) && j.esta ? p.fuerte : "transparent" }}>
              <Emblema rol={j.rol!} tamano={40} />
              <View style={{ flex: 1 }}><Texto fuerte numberOfLines={1}>{j.nombre}{j.n === v.yo.n ? " (vos)" : ""}</Texto><Chico>{`${ROLES[j.rol!].nombre} · ${!j.esta ? "se fue" : j.vivo ? "llegó al final" : "murió"}`}</Chico></View>
            </View>
          ))}
        </View>
        {olfato.length > 0 && <Panel titulo="Mejor olfato"><Texto>{`${juntar(olfato)}: ${mejor === 1 ? "marcó un lobo" : `marcó un lobo ${mejor} noches`} sin tener poderes.`}</Texto></Panel>}
        {!!v.historia?.length && <Panel titulo="Lo que pasó cada noche">
          {v.historia.map(x => (
            <View key={x.r} style={{ gap: 4, paddingBottom: 6 }}>
              <Texto fuerte color={p.acento}>{`Noche ${x.r}`}</Texto>
              <Renglon>{x.ataque ? `Los lobos fueron por ${n(x.ataque)}.` : "Los lobos no atacaron."}</Renglon>
              {x.medico && <Renglon>{`El médico cuidó a ${n(x.medico)}.`}</Renglon>}
              {x.mirada && <Renglon>{`La vidente miró a ${n(x.mirada)}: ${x.es_lobo ? "lobo" : "no es lobo"}.`}</Renglon>}
              {x.vida && <Renglon>La bruja usó la poción de vida.</Renglon>}
              {x.veneno && <Renglon>{`La bruja envenenó a ${n(x.veneno)}.`}</Renglon>}
              <Renglon>{x.muertos.length ? `${x.muertos.length > 1 ? "Murieron" : "Murió"} ${juntar(x.muertos.map(n))}.` : "No murió nadie."}</Renglon>
            </View>
          ))}
        </Panel>}
      </ScrollView>
      <View style={{ padding: 16, paddingTop: 10 }}>
        {mando ? <Boton ancho texto="Jugar otra vez" apagado={sala.ocupado} alTocar={() => void sala.manejar("otra")} />
          : <Texto color={p.gris} style={{ textAlign: "center" }}>{`Si juegan otra, la arma ${nombreDe(v, v.sala.anfitrion)}. Quedate acá.`}</Texto>}
      </View>
    </View>
  );
}
