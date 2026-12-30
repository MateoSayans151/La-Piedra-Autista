import { useState } from "react";
import { ScrollView } from "react-native";
import { BotonTexto, Chico, Subtitulo, Tarjeta, Texto } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { actualizar, avisar, useMundo } from "../../estado";
import { fechaLinda } from "../../fechas";
import { copiar } from "../../navegador";
import { rpc } from "../../nube";
import { llave, url } from "../../servidor";
import { listas, usePaleta } from "../../tema";
import type { Conexion } from "../../tipos";

const PASOS = [
  "En la computadora donde usás Foundry, abrí el mundo que querés conectar. En Gestionar módulos, activá «App del celular (La Piedra Autista)».",
  "Entrá a Configurar ajustes → App del celular, pegá los tres datos de abajo y guardá.",
  "En la pestaña Diarios tocá «App del celular» y después «Subir todo de nuevo». Desde ahí, los cambios se suben solos.",
  "Volvé a la app, a la pantalla Mesa, y mandale su código a cada usuario de Foundry. A quien ya habías sumado a mano, emparejalo con el suyo."
];

/** Solo para el DM: cómo conectar este mundo con uno de Foundry. La clave no se guarda en el celular. */
export function Conectar() {
  const mundo = useMundo();
  const carga = useCarga<Conexion>("krabor_mundo_conexion", { p_mundo: mundo?.id }, false);
  const [cambiar, setCambiar] = useState(false);
  if (!mundo) return null;
  return (
    <Segun carga={carga} vacio="">
      {c => (
        <ScrollView contentContainerStyle={listas.contenido}>
          <Tarjeta>
            <Texto fuerte>{c.foundry_nombre ? `Conectado con «${c.foundry_nombre}»` : "Todavía no está conectado"}</Texto>
            <Chico>{c.sincronizado ? `Última subida: ${fechaLinda(c.sincronizado)}` : "La app funciona igual sin Foundry. Al conectarlo aparecen los personajes, la historia y los diarios, y cada uno ve solo lo que puede ver en Foundry."}</Chico>
          </Tarjeta>
          <Subtitulo>Cómo se conecta</Subtitulo>
          {PASOS.map((x, i) => <Texto key={i}>{`${i + 1}. ${x}`}</Texto>)}
          <Subtitulo>Los tres datos</Subtitulo>
          <Dato nombre="URL del proyecto" valor={url} />
          <Dato nombre="Llave pública" valor={llave} />
          <Dato nombre={`Clave de sincronización de ${mundo.nombre}`} valor={c.clave} />
          <Chico>La clave es solo de este mundo: no la uses en otro ni se la pases a nadie, porque sirve para cambiar todo lo que hay adentro.</Chico>
          <Subtitulo>Cambiar la clave</Subtitulo>
          <Chico>Si la clave se filtró, o si querés conectar otro mundo de Foundry en lugar de este. Hay que pegar la nueva en Foundry.</Chico>
          <BotonTexto texto="Cambiar la clave" color={usePaleta().mal} alTocar={() => setCambiar(true)} />
          {cambiar && <Confirmar pregunta="¿Cambiar la clave?" detalle="La de ahora deja de andar y se corta la conexión con Foundry hasta que pegues la nueva. Los jugadores y sus respuestas no se pierden." si="Cambiarla" alCerrar={() => setCambiar(false)}
            que={async () => { await rpc("krabor_mundo_clave_cambiar", { p_mundo: mundo.id }); actualizar(); avisar("Clave cambiada. Copiá la nueva y pegala en Foundry."); }} />}
        </ScrollView>
      )}
    </Segun>
  );
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  const tocar = async () => avisar(await copiar(valor) ? "Copiado." : "No se pudo copiar. Mantené apretado el texto.");
  return (
    <Tarjeta style={{ paddingBottom: 6 }}>
      <Chico>{nombre}</Chico>
      <Texto selectable letra="chico">{valor}</Texto>
      <BotonTexto texto="Copiar" alTocar={tocar} style={{ marginLeft: -12 }} />
    </Tarjeta>
  );
}
