import { useState } from "react";
import { View } from "react-native";
import { BotonTexto, Casilla, Chico, Filtro, Opcion, Texto } from "../../componentes/basicos";
import { CamposPlata, enNumeros, type Montos } from "../../componentes/CamposPlata";
import { useCarga } from "../../componentes/carga";
import { FilaJuego } from "../../componentes/FilaJuego";
import { FechaYHora } from "../../componentes/FechaYHora";
import { Campo, Formulario, Guardar } from "../../componentes/formulario";
import { datosDe } from "../../componentes/VerJuego";
import { avisar, ir } from "../../estado";
import { limpiarMapa } from "../../externo";
import { enUnaSemana, momento } from "../../fechas";
import { rpc } from "../../nube";
import type { Casa, Juego, Juntada, TipoJuntada } from "../../tipos";

const TIPOS: [TipoJuntada, string][] = [["comun", "Juntada"], ["juegos", "Juegos de mesa"], ["futbol", "Fútbol"]];
/** El título que queda si no escriben ninguno. */
const TITULOS: Record<TipoJuntada, string> = { comun: "", juegos: "Noche de juegos", futbol: "Partido de fútbol" };
const LADOS = [5, 6, 7, 8];

export function EditarJuntada({ juntada: j }: { juntada: Juntada | null }) {
  const [tipo, setTipo] = useState<TipoJuntada>(j?.tipo ?? "comun");
  const [titulo, setTitulo] = useState(j?.titulo ?? "");
  const [fecha, setFecha] = useState(() => j ? momento(j.fecha) : enUnaSemana(21));
  const [casa, setCasa] = useState(j?.casa ?? null);
  const [lugar, setLugar] = useState(j && !j.casa ? j.lugar : "");
  const [notas, setNotas] = useState(j?.notas ?? "");
  const [juegos, setJuegos] = useState<string[]>([]);   // los que se suman ahora
  const [lado, setLado] = useState(j?.partido?.lado ?? 5);
  const [mapa, setMapa] = useState(j?.partido?.mapa ?? "");
  const [reserve, setReserve] = useState(false);
  const [montos, setMontos] = useState<Montos>({ total: "", cada: "" });
  const futbol = tipo === "futbol";
  const final = titulo.trim() || TITULOS[tipo];

  const guardar = async () => {
    const { total, porPersona } = enNumeros(montos);
    await rpc("piedra_juntada_armar", {
      p_id: j?.id ?? null, p_titulo: final, p_fecha: fecha.toISOString(), p_casa: futbol ? null : casa, p_lugar: casa && !futbol ? "" : lugar, p_notas: notas,
      p_tipo: tipo, p_juegos: tipo === "juegos" ? juegos : [],
      p_partido: futbol ? { lado, mapa: limpiarMapa(mapa), ...(!j && reserve && { reservo_yo: true, por_persona: porPersona, total }) } : null
    });
    avisar(j ? "Juntada actualizada." : "Juntada creada. A los demás les llega el aviso.");
  };
  return (
    <Formulario>
      <Texto fuerte>¿Qué se hace?</Texto>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {TIPOS.map(([t, nombre]) => <Filtro key={t} texto={nombre} elegido={tipo === t} alTocar={() => setTipo(t)} />)}
      </View>
      <Campo nombre={TITULOS[tipo] ? `Título (si no ponés nada: ${TITULOS[tipo]})` : "Título. Ej.: Asado en lo de Ana"} valor={titulo} alCambiar={setTitulo} />
      <FechaYHora fecha={fecha} alCambiar={setFecha} />

      {futbol ? (
        <>
          <Texto fuerte>¿De cuánto?</Texto>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {LADOS.map(n => <Filtro key={n} texto={`${n} vs ${n}`} elegido={lado === n} alTocar={() => setLado(n)} />)}
          </View>
          <Campo nombre="Cancha" valor={lugar} alCambiar={setLugar} />
          <Campo nombre="Dirección o enlace de Google Maps (opcional)" valor={mapa} alCambiar={setMapa} autoCapitalize="none" />
          {j ? <Chico>Quién reservó y cuánto se paga se cambia desde la juntada, en «Reserva y precio».</Chico>
            : <Casilla texto="La cancha la reservé yo" valor={reserve} alCambiar={setReserve} />}
          {!j && reserve && <CamposPlata valor={montos} lado={lado} alCambiar={setMontos} />}
        </>
      ) : <EnQueCasa casa={casa} elegir={setCasa} lugar={lugar} cambiarLugar={setLugar} />}

      {tipo === "juegos" && <QueJuegos juntada={j} elegidos={juegos} cambiar={setJuegos} />}

      <Campo nombre="Notas (opcional)" valor={notas} alCambiar={setNotas} lineas={3} />
      <Chico>{j ? "Si cambiás la fecha, se vuelve a preguntar a todos si pueden." : futbol ? "Después de crearla podés anotar bebidas y otras cosas." : "Después de crearla podés anotar bebidas y comida."}</Chico>
      <Guardar texto={j ? "Guardar" : "Crear y avisar al grupo"} listo={!!final} que={guardar} />
    </Formulario>
  );
}

function EnQueCasa({ casa, elegir, lugar, cambiarLugar }: { casa: string | null; elegir: (id: string | null) => void; lugar: string; cambiarLugar: (t: string) => void }) {
  const casas = useCarga<Casa[]>("piedra_casas_lista").valor ?? [];
  return (
    <>
      <Texto fuerte>¿En qué casa?</Texto>
      <View>
        {casas.map(c => <Opcion key={c.id} nombre={c.nombre} detalle={c.direccion} elegida={casa === c.id} alTocar={() => elegir(c.id)} />)}
        <Opcion nombre="Otro lugar" elegida={casa === null} alTocar={() => elegir(null)} />
      </View>
      {casa === null && <Campo nombre="Lugar o dirección" valor={lugar} alCambiar={cambiarLugar} />}
      {casas.length === 0 && <Chico>Las casas se cargan en la pestaña Grupo, en Casas.</Chico>}
    </>
  );
}

/** Los juegos cargados, para elegir varios. Los que ya estaban anotados se sacan desde la juntada, así nadie borra lo de otro sin querer. */
function QueJuegos({ juntada: j, elegidos, cambiar }: { juntada: Juntada | null; elegidos: string[]; cambiar: (ids: string[]) => void }) {
  const todos = useCarga<Juego[]>("piedra_juegos_todos").valor ?? [];
  const yaEstan = (j?.cosas ?? []).filter(c => c.tipo === "juego");
  const lista = todos.filter(g => !yaEstan.some(c => c.juego === g.id));
  return (
    <View style={{ gap: 8 }}>
      <Texto fuerte>¿A qué se juega?</Texto>
      {yaEstan.length > 0 && <Chico>{`Ya anotados: ${yaEstan.map(c => c.texto).join(", ")}.`}</Chico>}
      {lista.map(g => {
        const elegido = elegidos.includes(g.id);
        return <FilaJuego key={g.id} juego={g} detalle={[datosDe(g), g.mio ? "es tuyo" : `de ${g.duenio}`].filter(Boolean).join(" · ")} elegido={elegido}
          alTocar={() => cambiar(elegido ? elegidos.filter(id => id !== g.id) : [...elegidos, g.id])} />;
      })}
      {todos.length === 0 && <Chico>Todavía no hay juegos cargados.</Chico>}
      <BotonTexto texto="Cargar un juego nuevo" alTocar={() => ir({ tipo: "editarJuego", juego: null })} />
    </View>
  );
}
