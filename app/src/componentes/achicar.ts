import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export type Achicada = { base64: string; ancho: number; alto: number; uri: string };

/**
 * Achica una foto a `lado` píxeles de lado más largo y la devuelve como JPEG en base64. La versión web está en achicar.web.ts.
 * Es un dibujo nuevo: no quedan los datos de la original (dónde y cuándo se sacó, con qué celular).
 */
export async function aJpeg(uri: string, width: number, height: number, lado: number, calidad: number): Promise<Achicada> {
  const imagen = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > lado) imagen.resize(width >= height ? { width: lado } : { height: lado });
  const r = await (await imagen.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: calidad, base64: true });
  return { base64: r.base64?.replace(/\s/g, "") ?? "", ancho: r.width, alto: r.height, uri: r.uri };
}
