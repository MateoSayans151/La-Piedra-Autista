import { createContext, useContext } from "react";
import type { TextStyle } from "react-native";

/**
 * Los colores de la app. Hay una paleta por app: la de La Piedra (blanco y amarillo) y la de Dragones (noche y ámbar).
 * Para cambiar un color de toda la app alcanza con tocarlo acá.
 */
const piedra = {
  fondo: "#FFFFFF",         // fondo de las pantallas
  barra: "#FFC91F",         // barra de arriba
  panel: "#F6F5F1",         // tarjetas y barra de abajo
  panelAlto: "#E9E6DD",     // detalles sobre las tarjetas
  texto: "#1E1B12",
  gris: "#625D50",          // texto secundario
  fuerte: "#FFC91F",        // botones principales
  sobreFuerte: "#1E1B12",   // texto sobre los botones
  acento: "#7A5700",        // títulos y textos destacados
  elegido: "#FFC91F",       // pestaña o filtro elegido
  sobreElegido: "#1E1B12",
  bien: "#2B6E33", talvez: "#2C5F8A", mal: "#B3261E",
  linea: "#CFCABD",
  oscura: false
};
export type Paleta = typeof piedra;

const dnd: Paleta = {
  fondo: "#12151C", barra: "#12151C", panel: "#1C212B", panelAlto: "#272D3A",
  texto: "#ECE7DC", gris: "#A9AFBC", fuerte: "#E3A857", sobreFuerte: "#12151C",
  acento: "#E3A857", elegido: "#4A3A20", sobreElegido: "#E3A857",
  bien: "#8FC08A", talvez: "#9CC3E0", mal: "#E5766B", linea: "#454D5E", oscura: true
};
export const paletas = { piedra, dnd };

/** Los colores de la piedra del ícono: el cuerpo y las dos caras donde le da la luz. */
export const coloresPiedra = { cuerpo: piedra.texto, caraClara: "#4A4433", caraOscura: "#35301F" };

export const ContextoPaleta = createContext<Paleta>(piedra);
export const usePaleta = () => useContext(ContextoPaleta);

/** Tamaños de letra. */
export const letras = {
  enorme: { fontSize: 28, lineHeight: 36 },
  grande: { fontSize: 24, lineHeight: 32 },
  titulo: { fontSize: 22, lineHeight: 28 },
  subtitulo: { fontSize: 16, lineHeight: 24 },
  normal: { fontSize: 16, lineHeight: 24 },
  boton: { fontSize: 14, lineHeight: 20, fontWeight: "500" },
  chico: { fontSize: 13, lineHeight: 18 }
} as const satisfies Record<string, TextStyle>;

/** Dragones usa títulos con serifa, como un libro viejo; La Piedra, letra gruesa y simple. */
export const letraDeTitulo = (p: Paleta): TextStyle => p.oscura ? { fontFamily: "serif", fontWeight: "600" } : { fontWeight: "700" };

/** Espacios de las listas. Abajo queda lugar para el botón flotante. */
export const listas = {
  contenido: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 96, gap: 10 },
  encabezado: { gap: 10 }
} as const;
