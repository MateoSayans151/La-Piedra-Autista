import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/** Achica una foto a `lado` píxeles de lado más largo y la devuelve como JPEG en base64. La versión web está en achicar.web.ts. */
export async function aJpeg(uri: string, width: number, height: number, lado: number, calidad: number): Promise<string> {
  const imagen = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > lado) imagen.resize(width >= height ? { width: lado } : { height: lado });
  const { base64 } = await (await imagen.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: calidad, base64: true });
  return base64?.replace(/\s/g, "") ?? "";
}
