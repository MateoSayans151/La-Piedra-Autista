import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Boton, BotonBorde, BotonTexto, Casilla, Chico, Filtro, Texto } from "../../componentes/basicos";
import { hacer } from "../../estado";
import { compartirSala, enlaceDe } from "../../lobo/compartir";
import { legible } from "../../lobo/nube";
import { qr } from "../../lobo/qr";
import { ESPECIALES, MAXIMO, MINIMO, ORDEN, ROLES, contar, minutos, repartoSugerido } from "../../lobo/reglas";
import { paletaLobo as p } from "../../lobo/tema";
import type { Reparto, Rol, Vista } from "../../lobo/tipos";
import type { Sala } from "../../lobo/useSala";
import { DibujoQr, Emblema } from "./dibujos";
import { Panel, Titulo, nombreDe } from "./piezas";
import { Reglas } from "./Reglas";

const TIEMPOS = [
  { clave: "seg_noche", nombre: "Noche", valores: [30, 40, 60, 90] },
  { clave: "seg_debate", nombre: "Debate", valores: [60, 120, 180, 300, 600] },
  { clave: "seg_voto", nombre: "Votación", valores: [30, 45, 60, 90] }
] as const;

/** Antes de repartir: invitar, ver quién está y elegir con qué cartas se juega. */
export function Espera({ sala, vista: v }: { sala: Sala; vista: Vista }) {
  const { codigo } = v.sala;
  const mando = v.sala.anfitrion === v.yo.n;
  const enlace = enlaceDe(codigo);
  const cuadros = useMemo(() => enlace ? qr(enlace) : null, [enlace]);
  const estan = v.jugadores.filter(j => j.conectado).length;
  const reparto: Reparto = v.sala.roles ?? repartoSugerido(Math.max(estan, MINIMO));
  const total = Math.max(estan, MINIMO), aldeanos = total - contar(reparto), lobos = reparto.lobo ?? 0;
  const problema = estan < MINIMO ? `Faltan ${MINIMO - estan} para empezar` : aldeanos < 0 ? "Hay más cartas que jugadores" : lobos * 2 >= estan - 1 ? "Son demasiados lobos" : "";
  const poner = (rol: Rol, n: number) => void sala.ajustar({ roles: { ...Object.fromEntries(ORDEN.filter(r => r !== "aldeano").map(r => [r, reparto[r] ?? 0])), [rol]: n } });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View style={e.invitar}>
          {cuadros && <DibujoQr cuadros={cuadros} lado={132} />}
          <View style={{ flex: 1, gap: 8 }}>
            <Chico>Código de la sala</Chico>
            <Titulo tamano={30}>{legible(codigo)}</Titulo>
            <Boton texto="Compartir" alTocar={() => void hacer("compartir", () => compartirSala(codigo))} style={{ alignSelf: "stretch" }} />
          </View>
        </View>
        <Chico>Con el enlace o el código juega cualquiera, aunque no sea del grupo. No hay que instalar nada.</Chico>

        <Panel titulo={`En la sala: ${v.jugadores.length} de ${MAXIMO}`}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {v.jugadores.map(j => (
              <View key={j.n} style={[e.persona, !j.conectado && { opacity: 0.55 }]}>
                <Texto fuerte numberOfLines={1}>{j.nombre}</Texto>
                <Chico>{[j.n === v.yo.n && "vos", j.n === v.sala.anfitrion && "maneja la sala", j.invitado && "invitado", !j.conectado && "sin señal"].filter(Boolean).join(" · ") || "del grupo"}</Chico>
              </View>
            ))}
          </View>
        </Panel>

        <Panel titulo="Las cartas de esta partida">
          {mando ? <>
            <Fila rol="lobo" cuantos={lobos} detalle="">
              <BotonBorde texto="−" style={e.redondo} apagado={lobos <= 1} alTocar={() => poner("lobo", lobos - 1)} />
              <BotonBorde texto="+" style={e.redondo} apagado={(lobos + 1) * 2 >= total - 1} alTocar={() => poner("lobo", lobos + 1)} />
            </Fila>
            {ESPECIALES.map(r => (
              <Fila key={r} rol={r} cuantos={reparto[r] ?? 0} detalle={ROLES[r].es}>
                <Filtro texto={reparto[r] ? "Juega" : "No va"} elegido={!!reparto[r]} alTocar={() => poner(r, reparto[r] ? 0 : 1)} />
              </Fila>
            ))}
            <Chico>{aldeanos >= 0 ? `Y ${aldeanos === 1 ? "un aldeano" : `${aldeanos} aldeanos`}, para completar ${total}.` : `Sobran ${-aldeanos} cartas para ${total} jugadores.`}</Chico>
            {v.sala.roles && <BotonTexto texto="Volver al reparto sugerido" alTocar={() => void sala.ajustar({ roles: null })} />}
          </> : <Chico color={p.texto}>{resumen({ ...reparto, aldeano: Math.max(0, aldeanos) })}</Chico>}
        </Panel>

        <Panel titulo="Tiempos y ajustes" abierto={false}>
          {mando ? <>
            {TIEMPOS.map(t => (
              <View key={t.clave} style={{ gap: 6 }}>
                <Chico>{t.nombre}</Chico>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{t.valores.map(s => <Filtro key={s} texto={minutos(s)} elegido={v.sala[t.clave] === s} alTocar={() => void sala.ajustar({ [t.clave]: s })} />)}</View>
              </View>
            ))}
            <Casilla texto="Al morir se muestra la carta" valor={v.sala.revelar} alCambiar={x => void sala.ajustar({ revelar: x })} />
            <Casilla texto="Los muertos ven las cartas de todos" valor={v.sala.muertos_ven} alCambiar={x => void sala.ajustar({ muertos_ven: x })} />
          </> : <>
            <Chico color={p.texto}>{`Noche: ${minutos(v.sala.seg_noche)}. Debate: ${minutos(v.sala.seg_debate)}. Votación: ${minutos(v.sala.seg_voto)}.`}</Chico>
            <Chico color={p.texto}>{`Al morir ${v.sala.revelar ? "" : "no "}se muestra la carta. Los muertos ${v.sala.muertos_ven ? "" : "no "}ven las cartas de todos.`}</Chico>
          </>}
        </Panel>
        <Panel titulo="Cómo se juega" abierto={false}><Reglas /></Panel>
      </ScrollView>
      <View style={{ padding: 16, paddingTop: 10 }}>
        {mando ? <Boton ancho texto={problema || "Repartir las cartas"} apagado={!!problema || sala.ocupado} alTocar={() => void sala.repartir()} />
          : <Texto style={{ textAlign: "center" }} color={p.gris}>{`Esperando a que ${nombreDe(v, v.sala.anfitrion)} reparta las cartas.`}</Texto>}
      </View>
    </View>
  );
}

function Fila({ rol, cuantos, detalle, children }: { rol: Rol; cuantos: number; detalle: string; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48 }}>
      <View style={{ opacity: cuantos ? 1 : 0.4 }}><Emblema rol={rol} tamano={36} /></View>
      <View style={{ flex: 1 }}><Texto fuerte>{rol === "lobo" ? `${cuantos} ${cuantos === 1 ? "lobo" : "lobos"}` : ROLES[rol].nombre}</Texto>{!!detalle && <Chico>{detalle}</Chico>}</View>
      {children}
    </View>
  );
}

/** «2 lobos, vidente, médico y 3 aldeanos» */
export function resumen(r: Reparto): string {
  const partes = ORDEN.filter(rol => r[rol]).map(rol => r[rol] === 1 ? ROLES[rol].nombre.toLowerCase() : `${r[rol]} ${ROLES[rol].plural.toLowerCase()}`);
  const texto = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : partes[0] ?? "";
  return `${texto[0]?.toUpperCase() ?? ""}${texto.slice(1)}.`;
}

const e = StyleSheet.create({
  invitar: { flexDirection: "row", gap: 16, alignItems: "center", backgroundColor: p.panel, borderRadius: 14, padding: 14 },
  persona: { flexGrow: 1, flexBasis: "46%", backgroundColor: p.panelAlto, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  redondo: { width: 44, height: 44, paddingHorizontal: 0 }
});
