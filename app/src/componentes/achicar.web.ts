import type { Achicada } from "./achicar";

/** Igual que achicar.ts, con lo que trae el navegador. Dibuja directo en chico: el iPhone no deja dibujar una foto entera de 48 megapíxeles. */
export async function aJpeg(uri: string, width: number, height: number, lado: number, calidad: number): Promise<Achicada> {
  const imagen = new Image();
  imagen.src = uri;
  await imagen.decode();
  const escala = Math.min(1, lado / Math.max(width, height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(width * escala));
  lienzo.height = Math.max(1, Math.round(height * escala));
  const dibujo = lienzo.getContext("2d");
  if (!dibujo) throw new Error("El navegador no dejó achicar la foto.");
  dibujo.fillStyle = "#FFFFFF";   // si era un PNG con transparencias, que no quede negro
  dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
  dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const nueva = lienzo.toDataURL("image/jpeg", calidad), ancho = lienzo.width, alto = lienzo.height;
  lienzo.width = lienzo.height = 0;   // el iPhone tarda en soltar la memoria de los dibujos, y acá pueden ser veinte seguidos
  return { base64: nueva.split(",")[1] ?? "", ancho, alto, uri: nueva };
}
