import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { BotonTexto, Chico, Subtitulo, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { ir } from "../../estado";
import { usePaleta } from "../../tema";
import type { Campeon, InicioArcade, JuegoArcade, PuestoGeneral } from "../../tipos/arcade";
import { Apilar } from "./Apilar";
import { Dibujo, JUEGOS, ORDEN } from "./juegos";
import { COLORES, Piedra } from "./piedras";
import { Reflejos } from "./Reflejos";
import { Trivia } from "./Trivia";
import { Viborita } from "./Viborita";

const PANTALLAS: Record<JuegoArcade, () => React.ReactNode> = { reflejos: Reflejos, viborita: Viborita, apilar: Apilar, trivia: Trivia };

export const nombreDeJuego = (juego: JuegoArcade) => JUEGOS[juego].nombre;
/** La pantalla de un juego. */
export function VerJuegoArcade({ juego }: { juego: JuegoArcade }) {
  const Pantalla = PANTALLAS[juego];
  return <Pantalla />;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** "28 dic al 3 ene". Las fechas vienen como 2026-12-28. */
function semana({ desde, hasta }: { desde: string; hasta: string }) {
  const [, m1, d1] = desde.split("-").map(Number), [, m2, d2] = hasta.split("-").map(Number);
  return `${d1}${m1 === m2 ? "" : ` ${MESES[m1 - 1]}`} al ${d2} ${MESES[m2 - 1]}`;
}
const puntos = (n: number) => n === 1 ? "1 punto" : `${n} puntos`;

/** La pestaña del Arcade: los juegos, la tabla de la semana y los campeones. */
export function Arcade() {
  const carga = useCarga<InicioArcade>("arcade_inicio");
  return (
    <Segun carga={carga} vacio="No se pudo abrir el Arcade.">
      {a => (
        <ScrollView contentContainerStyle={e.pantalla}>
          {/* Lugar para una tarjeta destacada de todo el ancho (el Werewolf): va acá, arriba de los juegos. */}
          <View style={e.juegos}>{ORDEN.map(j => <TarjetaJuego key={j} juego={j} datos={a} />)}</View>
          <General datos={a} />
          <Campeones lista={a.campeones} />
        </ScrollView>
      )}
    </Segun>
  );
}

function TarjetaJuego({ juego, datos }: { juego: JuegoArcade; datos: InicioArcade }) {
  const p = usePaleta();
  const { nombre, marca } = JUEGOS[juego];
  const tabla = datos.juegos[juego] ?? [], mia = tabla.find(x => x.yo), primero = tabla[0];
  const falta = juego === "trivia" && datos.trivia_hechas < 5;
  return (
    <Pressable onPress={() => ir({ tipo: "arcade", juego })} accessibilityRole="button" android_ripple={{ color: p.linea }} style={[e.juego, { backgroundColor: p.panel }]}>
      <View style={[e.dibujo, { backgroundColor: COLORES.amarillo }]}><Dibujo juego={juego} /></View>
      <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12, gap: 1 }}>
        <Texto letra="subtitulo">{nombre}</Texto>
        {falta ? <Texto letra="chico" fuerte color={p.acento}>{datos.trivia_hechas ? "La dejaste por la mitad" : "Te falta la de hoy"}</Texto> : <Chico color={p.texto}>{mia ? `Vos: ${marca(mia.puntaje)}` : "Todavía no jugaste"}</Chico>}
        <Chico>{!primero ? "Nadie en la punta" : primero.yo ? "Vas primero" : `1.º ${primero.nombre}: ${marca(primero.puntaje)}`}</Chico>
      </View>
    </Pressable>
  );
}

function General({ datos: a }: { datos: InicioArcade }) {
  const p = usePaleta();
  const [reglas, setReglas] = useState(false);
  const resto = a.general.slice(3);
  return (
    <View>
      <Subtitulo style={{ marginBottom: 0 }}>Tabla de la semana</Subtitulo>
      <Chico>{`Del ${semana(a)}. Se define el domingo a la medianoche.`}</Chico>
      {a.general.length === 0 ? <Texto color={p.gris} style={{ marginTop: 10 }}>Todavía no jugó nadie esta semana. Quien arranque va primero.</Texto> : <Podio primeros={a.general.slice(0, 3)} />}
      {resto.map((x, i) => (
        <View key={i} style={[e.fila, x.yo && { backgroundColor: COLORES.arena }]}>
          <Texto fuerte color={p.acento} style={{ width: 36 }}>{x.puesto}.º</Texto>
          <Texto style={{ flex: 1 }} fuerte={x.yo} numberOfLines={1}>{x.yo ? "Vos" : x.nombre}</Texto>
          <Texto>{puntos(x.puntos)}</Texto>
        </View>
      ))}
      <BotonTexto texto={reglas ? "Ocultar cómo se puntúa" : "Cómo se puntúa"} alTocar={() => setReglas(!reglas)} style={{ marginLeft: -12 }} />
      {reglas && (
        <View style={{ gap: 6 }}>
          <Texto>En cada juego cuenta tu mejor marca de la semana; en la trivia se suman todos los días. El primero se lleva 5 puntos, el segundo 3, el tercero 2 y el resto 1.</Texto>
          <Texto>Si dos empatan en un juego, va adelante quien llegó antes a esa marca. Si empatan en la tabla, gana quien tenga más primeros puestos; si siguen iguales, comparten el título.</Texto>
        </View>
      )}
    </View>
  );
}

/** Los tres primeros, cada uno arriba de su pila de piedras. */
function Podio({ primeros }: { primeros: PuestoGeneral[] }) {
  const p = usePaleta();
  const [uno, dos, tres] = primeros;
  return (
    <View style={e.podio} accessible accessibilityLabel={primeros.map(x => `${x.puesto}.º ${x.nombre}, ${puntos(x.puntos)}`).join(". ")}>
      {[dos, uno, tres].map((x, i) => (
        <View key={i} style={{ flex: 1, alignItems: "center" }}>
          {x && (
            <>
              <Texto fuerte numberOfLines={1} style={{ maxWidth: "96%" }}>{x.yo ? "Vos" : x.nombre}</Texto>
              <Chico style={{ marginBottom: 6 }}>{puntos(x.puntos)}</Chico>
              {Array.from({ length: Math.max(1, 4 - x.puesto) }, (_, n) => (
                <View key={n} style={{ marginTop: 1 }}><Piedra ancho={70 + n * 11 + (n % 2) * 4} alto={28} semilla={i * 3 + n + 1} dorada={n === 0 && x.puesto === 1} /></View>
              ))}
              <Texto fuerte color={p.acento} style={{ marginTop: 4 }}>{x.puesto}.º</Texto>
            </>
          )}
        </View>
      ))}
    </View>
  );
}

function Campeones({ lista }: { lista: Campeon[] }) {
  const p = usePaleta();
  return (
    <View>
      <Subtitulo>Campeones</Subtitulo>
      {lista.length === 0 && <Texto color={p.gris}>El primer campeón sale este domingo.</Texto>}
      {lista.map(c => (
        <View key={c.desde} style={[e.fila, c.yo && { backgroundColor: COLORES.arena }]}>
          <Piedra ancho={30} alto={15} semilla={1} dorada />
          <View style={{ flex: 1 }}><Texto fuerte>{c.nombres.join(" y ")}</Texto><Chico>{`Del ${semana(c)}`}</Chico></View>
          <Texto>{puntos(c.puntos)}</Texto>
        </View>
      ))}
    </View>
  );
}

const e = StyleSheet.create({
  pantalla: { padding: 16, paddingBottom: 32, gap: 18 },
  juegos: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  juego: { flexGrow: 1, flexBasis: "46%", borderRadius: 14, overflow: "hidden" },
  dibujo: { height: 96, alignItems: "center", justifyContent: "center" },
  podio: { flexDirection: "row", alignItems: "flex-end", marginTop: 14, marginBottom: 6 },
  fila: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 10, borderRadius: 8 }
});
