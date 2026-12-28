import { useState } from "react";
import { ScrollView, View } from "react-native";
import { actualizar, avisar, hacer, useEstado } from "../estado";
import { rpc } from "../nube";
import { usePaleta } from "../tema";
import type { Integrante, Juntada, Partido } from "../tipos";
import { BotonBorde, Chico, Opcion, Tarjeta, Texto } from "./basicos";
import { CamposPlata, enNumeros, type Montos } from "./CamposPlata";
import { useCarga } from "./carga";
import { Dialogo } from "./dialogos";
import { plata } from "./plata";

export const cuantosVan = (j: Juntada) => j.respuestas.filter(r => r.respuesta === "si").length;

/** "7 de 10 · faltan 3" */
export function lugares(j: Juntada, p: Partido): string {
  const van = cuantosVan(j), hacen = p.lado * 2, faltan = hacen - van;
  return `${van} de ${hacen} · ${faltan > 0 ? `falta${faltan === 1 ? "" : "n"} ${faltan}` : faltan === 0 ? "están completos" : `sobra${faltan === -1 ? "" : "n"} ${-faltan}`}`;
}

/** Cuántos faltan, quién reservó la cancha y cuánto se le paga. */
export function DatosPartido({ juntada: j, partido: x }: { juntada: Juntada; partido: Partido }) {
  const p = usePaleta();
  const [abierto, setAbierto] = useState(false);
  const monto = x.por_persona && plata(x.por_persona);
  const cambia = !j.cancelada && (x.editable || !x.reservo);
  return (
    <Tarjeta>
      <Texto letra="titulo">{`Fútbol ${x.lado} vs ${x.lado}`}</Texto>
      <Texto fuerte color={cuantosVan(j) >= x.lado * 2 ? p.bien : p.acento}>{`Van ${lugares(j, x)}`}</Texto>
      <Texto>{x.reserve_yo ? "Reservaste vos" : x.reservo ? `Reservó ${x.reservo}` : "Todavía nadie reservó la cancha"}</Texto>
      {monto && <Texto fuerte>{x.reserve_yo ? `Cada uno te paga ${monto}` : x.reservo ? `Cada uno le paga ${monto}` : `Cada uno paga ${monto}`}</Texto>}
      {!monto && x.reservo && <Chico>Falta anotar cuánto paga cada uno.</Chico>}
      {!!x.total && <Chico>{`La cancha sale ${plata(x.total)} en total.`}</Chico>}
      {cambia && <BotonBorde style={{ marginTop: 6 }} texto={x.editable ? "Reserva y precio" : "La reservé yo"} alTocar={() => setAbierto(true)} />}
      {abierto && <CambiarReserva juntada={j} partido={x} alCerrar={() => setAbierto(false)} />}
    </Tarjeta>
  );
}

function CambiarReserva({ juntada: j, partido: x, alCerrar }: { juntada: Juntada; partido: Partido; alCerrar: () => void }) {
  const yo = useEstado(e => e.yo?.id) ?? null;
  const gente = useCarga<Integrante[]>("piedra_grupo_lista").valor ?? [];
  const [quien, setQuien] = useState(x.editable ? x.reservo_id : yo);
  const [montos, setMontos] = useState<Montos>({ total: String(x.total ?? ""), cada: String(x.por_persona ?? "") });
  const [ocupado, setOcupado] = useState(false);
  const guardar = async () => {
    setOcupado(true);
    const { total, porPersona } = enNumeros(montos);
    const bien = await hacer("reserva de la cancha", () => rpc("piedra_partido_reservar", { p_juntada: j.id, p_reservo: quien, p_por_persona: porPersona, p_total: total }));
    setOcupado(false);
    alCerrar();
    if (bien) { actualizar(); avisar(porPersona ? "Guardado. A los que van les llega el aviso si cambió el precio." : "Guardado."); }
  };
  return (
    <Dialogo titulo={x.editable ? "Reserva y precio" : "La reservé yo"} alCerrar={alCerrar} si={{ texto: "Guardar", apagado: ocupado, alTocar: guardar }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
        <CamposPlata valor={montos} lado={x.lado} alCambiar={setMontos} />
        <Chico>La app solo lleva la cuenta: la plata se la pasan entre ustedes.</Chico>
        {x.editable && (
          <View>
            <Texto fuerte>¿Quién reservó?</Texto>
            <Opcion nombre="Nadie todavía" elegida={quien === null} alTocar={() => setQuien(null)} />
            {gente.map(i => <Opcion key={i.id} nombre={i.yo ? `${i.nombre} (vos)` : i.nombre} elegida={quien === i.id} alTocar={() => setQuien(i.id)} />)}
          </View>
        )}
      </ScrollView>
    </Dialogo>
  );
}
