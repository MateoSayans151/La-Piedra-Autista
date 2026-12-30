import { View } from "react-native";
import { Chico, Subtitulo, Texto } from "../../componentes/basicos";
import { ORDEN, ROLES } from "../../lobo/reglas";
import { Emblema } from "./dibujos";

/** Las reglas, cortas. Si cambia algo en 9-lobo.sql, hay que cambiarlo acá. */
export function Reglas() {
  return (
    <View style={{ gap: 10 }}>
      <Texto>En el pueblo hay lobos disfrazados. Ellos se conocen; los demás no saben nada. Cada uno juega con su celular y la app hace de narrador, así nadie se queda afuera.</Texto>
      <Subtitulo>De noche</Subtitulo>
      <Texto>Todos eligen a alguien en su pantalla, tengan o no un poder: así no se nota quién hace qué. La noche dura un mínimo aunque ya hayan elegido todos.</Texto>
      <Subtitulo>De día</Subtitulo>
      <Texto>Se ve quién murió y se discute. Después votan todos a la vez: se va quien junte más votos. Si hay empate, o gana «Nadie», no se va nadie. Los votos se muestran al final.</Texto>
      <Subtitulo>Quién gana</Subtitulo>
      <Texto>El pueblo, cuando no quedan lobos. Los lobos, cuando son tantos como los demás. El bufón, si lo echan en una votación. Si pasan tres rondas sin que muera nadie, es empate.</Texto>
      <Subtitulo>Las cartas</Subtitulo>
      {ORDEN.map(r => (
        <View key={r} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Emblema rol={r} tamano={40} />
          <View style={{ flex: 1 }}><Texto fuerte>{ROLES[r].nombre}</Texto><Chico>{ROLES[r].es}</Chico></View>
        </View>
      ))}
      <Subtitulo>Para tener en cuenta</Subtitulo>
      <Texto>Si se acaba el tiempo, vale lo último que tocaste aunque no hayas puesto «Listo». El médico frena a los lobos, no al veneno. El cazador dispara antes de contar quién ganó. Si se te apaga el celular, volvé a abrir el enlace: seguís donde estabas.</Texto>
    </View>
  );
}
