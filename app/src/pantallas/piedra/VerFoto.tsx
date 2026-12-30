import { useState } from "react";
import { ActivityIndicator, Image, StyleSheet, View } from "react-native";
import { BotonBorde, BotonTexto, Chico, Texto, Vacio } from "../../componentes/basicos";
import { Segun, useCarga } from "../../componentes/carga";
import { Confirmar } from "../../componentes/dialogos";
import { actualizar, avisar, volver } from "../../estado";
import { fechaLinda } from "../../fechas";
import { borrarFoto, useEntera, useMini } from "../../fotos/ver";
import { usePaleta } from "../../tema";
import type { AlbumJuntada, Foto } from "../../tipos/fotos";

/** Una foto en grande, con quién la subió. Se pasa a la anterior y a la siguiente del álbum. */
export function VerFoto({ juntada, id }: { juntada: string; id: string }) {
  const [actual, setActual] = useState(id);
  const carga = useCarga<AlbumJuntada>("piedra_fotos_lista", { p_juntada: juntada });
  return (
    <Segun carga={carga} vacio="Esa juntada ya no existe.">
      {({ fotos }) => {
        const i = fotos.findIndex(f => f.id === actual);
        if (i < 0) return <Vacio texto="Esa foto ya no está." />;
        return <Grande foto={fotos[i]} lugar={`${i + 1} de ${fotos.length}`} anterior={i > 0 ? () => setActual(fotos[i - 1].id) : null} siguiente={i < fotos.length - 1 ? () => setActual(fotos[i + 1].id) : null} />;
      }}
    </Segun>
  );
}

type Props = { foto: Foto; lugar: string; anterior: (() => void) | null; siguiente: (() => void) | null };

function Grande({ foto: f, lugar, anterior, siguiente }: Props) {
  const p = usePaleta();
  const mini = useMini(f.id);
  const { uri, error, reintentar } = useEntera(f.id);
  const [borrar, setBorrar] = useState(false);
  const mostrar = uri ?? mini;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, backgroundColor: p.texto, alignItems: "center", justifyContent: "center" }}>
        {/* Mientras llega la grande se ve la miniatura */}
        {mostrar && <Image source={{ uri: mostrar }} resizeMode="contain" style={StyleSheet.absoluteFill} accessibilityLabel={f.autor ? `Foto de ${f.autor}` : "Foto"} />}
        {!uri && !error && <ActivityIndicator size="large" color={p.fuerte} accessibilityLabel="Cargando" />}
        {error && <View style={[e.error, { backgroundColor: p.panel }]}><Texto style={{ textAlign: "center" }}>{error}</Texto><BotonTexto texto="Reintentar" alTocar={reintentar} style={{ alignSelf: "center" }} /></View>}
      </View>
      <View style={{ padding: 16, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Texto fuerte>{f.mia ? "La subiste vos" : f.autor ? `La subió ${f.autor}` : "La subió alguien que ya no está en el grupo"}</Texto>
            <Chico>{`${fechaLinda(f.creado)} · ${lugar}`}</Chico>
          </View>
          {f.borrable && <BotonTexto texto="Borrar" color={p.mal} alTocar={() => setBorrar(true)} />}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <BotonBorde style={{ flex: 1 }} texto="Anterior" apagado={!anterior} alTocar={() => anterior?.()} />
          <BotonBorde style={{ flex: 1 }} texto="Siguiente" apagado={!siguiente} alTocar={() => siguiente?.()} />
        </View>
      </View>
      {borrar && <Confirmar pregunta="¿Borrar esta foto?" detalle="Deja de verla todo el grupo. En Google Drive queda 30 días en la papelera." si="Borrar" alCerrar={() => setBorrar(false)}
        que={async () => { await borrarFoto(f.id); volver(); actualizar(); avisar("Foto borrada."); }} />}
    </View>
  );
}

const e = StyleSheet.create({ error: { margin: 24, padding: 16, borderRadius: 12, gap: 6 } });
