import { useState } from "react";
import { View } from "react-native";
import { BotonBorde, BotonTexto, Chico } from "../../componentes/basicos";
import { Borrar, Campo, Formulario, Guardar } from "../../componentes/formulario";
import { FotoGrande } from "../../componentes/FotoJuego";
import { pedirFoto, useFoto } from "../../componentes/foto";
import { rpc } from "../../nube";
import type { Juego } from "../../tipos";

const aNumero = (t: string) => t ? Number(t) : null;

export function EditarJuego({ juego: g }: { juego: Juego | null }) {
  const [nombre, setNombre] = useState(g?.nombre ?? "");
  const [minimo, setMinimo] = useState(String(g?.minimo ?? ""));
  const [maximo, setMaximo] = useState(String(g?.maximo ?? ""));
  const [minutos, setMinutos] = useState(String(g?.minutos ?? ""));
  const [notas, setNotas] = useState(g?.notas ?? "");
  const [descripcion, setDescripcion] = useState(g?.descripcion ?? "");
  const [nueva, setNueva] = useState<string | null>(null);   // null = queda la que estaba, "" = se saca
  const anterior = useFoto(g?.id ?? "", g?.foto ?? null);
  const foto = nueva ?? anterior;
  const elegir = async (desde: "camara" | "galeria") => { const f = await pedirFoto(desde); if (f) setNueva(f); };
  const guardar = () => rpc("piedra_juego_cargar", {
    p_id: g?.id ?? null, p_nombre: nombre, p_minimo: aNumero(minimo), p_maximo: aNumero(maximo), p_minutos: aNumero(minutos), p_notas: notas,
    p_descripcion: descripcion, p_foto: nueva
  });
  return (
    <Formulario>
      <Campo nombre="Nombre del juego" valor={nombre} alCambiar={setNombre} />
      {!!foto && <FotoGrande base64={foto} nombre={nombre} />}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <BotonBorde texto="Sacar una foto" alTocar={() => elegir("camara")} />
        <BotonBorde texto="Elegir de la galería" alTocar={() => elegir("galeria")} />
        {!!foto && <BotonTexto texto="Quitar foto" alTocar={() => setNueva("")} />}
      </View>
      <Campo nombre="¿De qué se trata? (opcional)" valor={descripcion} alCambiar={setDescripcion} lineas={3} maxLength={1000} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Numero nombre="Mínimo" valor={minimo} alCambiar={setMinimo} />
        <Numero nombre="Máximo" valor={maximo} alCambiar={setMaximo} />
        <Numero nombre="Minutos" valor={minutos} alCambiar={setMinutos} />
      </View>
      <Chico>Mínimo y máximo de jugadores. Con eso la app sugiere qué jugar según cuántos van.</Chico>
      <Campo nombre="Notas (opcional). Ej.: le falta una carta" valor={notas} alCambiar={setNotas} />
      <Guardar texto="Guardar" listo={!!nombre.trim()} que={guardar} />
      {g && <Borrar texto="Borrar juego" pregunta={`¿Borrar ${g.nombre}?`} detalle="Sale de la lista del grupo." que={() => rpc("piedra_juego_borrar", { p_id: g.id })} />}
    </Formulario>
  );
}

function Numero({ nombre, valor, alCambiar }: { nombre: string; valor: string; alCambiar: (t: string) => void }) {
  return <Campo style={{ flex: 1 }} nombre={nombre} valor={valor} keyboardType="number-pad" alCambiar={t => alCambiar(t.replace(/\D/g, "").slice(0, 3))} />;
}
