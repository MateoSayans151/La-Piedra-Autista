import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { ir } from "../estado";
import { DE_UNA_VEZ, descartar, reintentar, subirFotos, useSubidas } from "../fotos/subida";
import { useMini } from "../fotos/ver";
import { usePaleta } from "../tema";
import type { AlbumJuntada, Foto } from "../tipos/fotos";
import { Boton, BotonBorde, BotonTexto, Chico, Subtitulo, Tarjeta, Texto } from "./basicos";
import { useCarga } from "./carga";
import { Dialogo } from "./dialogos";
import { elegirFotos } from "./foto";
import { Icono } from "./iconos";

/** El botón para subir fotos a una juntada y, debajo, cómo van las que se están subiendo. */
export function SubirFotos({ juntada, sobreAmarillo = false }: { juntada: string; sobreAmarillo?: boolean }) {
  const p = usePaleta();
  const [eligiendo, setEligiendo] = useState(false);
  const elegir = async (desde: "camara" | "galeria") => {
    const fotos = await elegirFotos(desde, DE_UNA_VEZ);
    setEligiendo(false);
    if (fotos.length) subirFotos(juntada, fotos);
  };
  return (
    <View style={{ gap: 10, marginTop: sobreAmarillo ? 8 : 0 }}>
      {sobreAmarillo
        ? <Pressable onPress={() => setEligiendo(true)} accessibilityRole="button" android_ripple={{ color: p.gris }} style={[e.oscuro, { backgroundColor: p.sobreFuerte }]}>
            <Icono nombre="camara" color={p.fuerte} tamano={20} /><Texto letra="boton" color={p.fuerte}>Subir fotos</Texto>
          </Pressable>
        : <Boton ancho texto="Subir fotos" alTocar={() => setEligiendo(true)} />}
      <Subidas juntada={juntada} />
      {eligiendo && (
        <Dialogo titulo="Subir fotos" alCerrar={() => setEligiendo(false)}>
          <BotonBorde ancho texto="Elegir de la galería" alTocar={() => elegir("galeria")} />
          <BotonBorde ancho texto="Sacar una foto" alTocar={() => elegir("camara")} />
          <Chico>{`Hasta ${DE_UNA_VEZ} por vez. Las ve todo el grupo y se guardan en el Drive de La Piedra, sin la ubicación.`}</Chico>
        </Dialogo>
      )}
    </View>
  );
}

function Subidas({ juntada }: { juntada: string }) {
  const p = usePaleta();
  const { fotos, hechas, esperandoInternet } = useSubidas();
  const mias = fotos.filter(f => f.juntada === juntada);
  const fallidas = mias.filter(f => f.error), faltan = mias.length - fallidas.length;
  if (!mias.length) return null;
  const todas = hechas + fotos.length;
  return (
    <Tarjeta style={{ backgroundColor: p.fondo }}>
      {faltan > 0 && (
        <>
          <Texto fuerte accessibilityLiveRegion="polite">{esperandoInternet ? "Esperando internet…" : faltan === 1 ? "Subiendo 1 foto…" : `Subiendo ${faltan} fotos…`}</Texto>
          <View style={[e.barra, { backgroundColor: p.panelAlto }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: todas, now: hechas }}>
            <View style={{ height: 6, width: `${Math.max(4, 100 * hechas / todas)}%`, backgroundColor: p.bien }} />
          </View>
          <Chico>{esperandoInternet ? "Siguen solas cuando vuelva la conexión. No cierres la app." : "No cierres la app hasta que terminen."}</Chico>
        </>
      )}
      {fallidas.length > 0 && (
        <>
          <Texto color={p.mal}>{fallidas.length === 1 ? "No se pudo subir 1 foto." : `No se pudieron subir ${fallidas.length} fotos.`}</Texto>
          <Chico>{fallidas[0].error}</Chico>
          <View style={{ flexDirection: "row" }}>
            <BotonTexto texto="Reintentar" alTocar={() => reintentar(juntada)} /><BotonTexto texto="Descartar" color={p.gris} alTocar={() => descartar(juntada)} />
          </View>
        </>
      )}
    </Tarjeta>
  );
}

const A_LA_VISTA = 4;

/** Las fotos dentro de una juntada: las últimas y el acceso al álbum entero. */
export function FotosJuntada({ juntada, cancelada }: { juntada: string; cancelada: boolean }) {
  const p = usePaleta();
  const { valor: album, error } = useCarga<AlbumJuntada>("piedra_fotos_lista", { p_juntada: juntada });
  const fotos = album?.fotos ?? [];
  if (cancelada && !fotos.length) return null;
  const abrir = () => ir({ tipo: "album", juntada });
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Subtitulo>Fotos</Subtitulo>
        {fotos.length > 0 && <BotonTexto texto={fotos.length === 1 ? "Ver álbum" : `Ver las ${fotos.length}`} alTocar={abrir} />}
      </View>
      {fotos.length > 0 && <View style={{ flexDirection: "row", gap: 4 }}>
        {fotos.slice(-A_LA_VISTA).map(f => <Mini key={f.id} foto={f} alTocar={() => ir({ tipo: "foto", juntada, id: f.id })} />)}
        {Array.from({ length: Math.max(0, A_LA_VISTA - fotos.length) }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
      </View>}
      {!album && error && <Chico>{error}</Chico>}
      {album && !fotos.length && <Chico color={p.gris}>Todavía no hay fotos.</Chico>}
      {album && !cancelada && <SubirFotos juntada={juntada} />}
    </View>
  );
}

/** Una miniatura cuadrada, que ocupa el ancho que le toque. */
export function Mini({ foto: f, alTocar }: { foto: Pick<Foto, "id" | "autor">; alTocar: () => void }) {
  const p = usePaleta();
  const uri = useMini(f.id);
  return (
    <Pressable onPress={alTocar} accessibilityRole="button" accessibilityLabel={f.autor ? `Foto de ${f.autor}` : "Foto"} style={[e.mini, { backgroundColor: p.panelAlto }]}>
      {uri && <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
    </Pressable>
  );
}

const e = StyleSheet.create({
  oscuro: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 48, borderRadius: 24, overflow: "hidden" },
  barra: { height: 6, borderRadius: 3, overflow: "hidden" },
  mini: { flex: 1, aspectRatio: 1, borderRadius: 6, overflow: "hidden" }
});
