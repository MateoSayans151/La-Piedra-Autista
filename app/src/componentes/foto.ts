import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { anotarError } from "../errores";
import { avisar } from "../estado";
import { rpc } from "../nube";
import { aJpeg } from "./achicar";

/* Fotos de los juegos: elegirlas, achicarlas y guardarlas en el celular para no bajarlas cada vez. Las de las juntadas están en ../fotos. */

/** Lado más largo de la foto, en píxeles. */
const LADO = 900;
const TOPE = 400_000;   // letras en base64; es el mismo límite que controla la base

/** Saca una foto o deja elegir de la galería, hasta `cuantas`. Vacío si la persona se arrepintió. */
export async function elegirFotos(desde: "camara" | "galeria", cuantas = 1): Promise<ImagePicker.ImagePickerAsset[]> {
  try {
    if (desde === "camara" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      avisar("Para sacar la foto hay que darle permiso a la cámara. También podés elegir una de la galería.");
      return [];
    }
    // La galería no necesita permiso: Android muestra las fotos y la app recibe solo las elegidas
    const abrir = desde === "camara" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
    const r = await abrir({ mediaTypes: ["images"], quality: 1, ...(desde === "galeria" && cuantas > 1 ? { allowsMultipleSelection: true, selectionLimit: cuantas, orderedSelection: true } : {}) });
    return r.canceled ? [] : r.assets;
  } catch (e) {
    anotarError("elegir una foto", e);
    avisar("No se pudo usar esa foto. Probá con otra.");
    return [];
  }
}

/** La foto de un juego, en JPEG y base64, o null si la persona se arrepintió. */
export async function pedirFoto(desde: "camara" | "galeria"): Promise<string | null> {
  const [foto] = await elegirFotos(desde);
  if (!foto) return null;
  try { return await achicar(foto); }
  catch (e) {
    anotarError("foto de un juego", e);
    avisar("No se pudo usar esa foto. Probá con otra.");
    return null;
  }
}

async function achicar({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<string> {
  for (const [lado, calidad] of [[LADO, 0.7], [LADO, 0.45], [600, 0.45]]) {
    const { base64: foto } = await aJpeg(uri, width, height, lado, calidad);
    if (foto && foto.length <= TOPE) return foto;
  }
  throw new Error("La foto no se pudo achicar lo suficiente.");
}

export const comoImagen = (base64: string) => `data:image/jpeg;base64,${base64}`;

/* ---------- Lo guardado en el celular ---------- */

const EN_MEMORIA = new Map<string, Promise<string | null>>();
// Empiezan con "pagina:" para que se borren al cerrar la sesión, como el resto de lo guardado
const PREFIJO = "pagina:foto:";
export const claveDeMini = (id: string) => `${PREFIJO}mini:${id}`;
const INDICE = "pagina:fotos";
// Android le da 6 MB a todo lo guardado y el iPhone, unos 2,5 millones de letras: las fotos más viejas dejan lugar a las nuevas
const LUGAR = Platform.OS === "web" ? 1_200_000 : 2_500_000;

let cola: Promise<void> = Promise.resolve();
export const recordar = (clave: string, foto: string) => { cola = cola.then(() => escribir(clave, foto)).catch(() => {}); };

async function escribir(clave: string, foto: string) {
  const viejas = JSON.parse(await AsyncStorage.getItem(INDICE) ?? "[]") as [string, number][];
  const quedan: [string, number][] = [[clave, foto.length]];
  let total = foto.length;
  const sobran: string[] = [];
  for (const [k, n] of viejas) {
    if (k === clave) continue;
    if (total + n <= LUGAR) { quedan.push([k, n]); total += n; } else sobran.push(k);
  }
  if (sobran.length) await AsyncStorage.multiRemove(sobran);
  await AsyncStorage.setItem(INDICE, JSON.stringify(quedan));
  await AsyncStorage.setItem(clave, foto);
}

async function traer(juego: string, version: number): Promise<string | null> {
  const clave = `${PREFIJO}${juego}:${version}`;
  const guardada = await AsyncStorage.getItem(clave).catch(() => null);
  if (guardada) return guardada;
  const foto = await rpc<string | null>("piedra_juego_foto", { p_juego: juego, p_version: version });
  if (foto) recordar(clave, foto);
  return foto;
}

/** La foto de un juego lista para mostrar. Mientras carga, o si no tiene, es null. `version` cambia con cada foto nueva. */
export function useFoto(juego: string, version: number | null): string | null {
  const clave = `${juego}:${version}`;
  const [r, setR] = useState<{ clave: string; foto: string | null }>({ clave, foto: null });
  useEffect(() => {
    if (version === null) return;
    let sigue = true;
    let pedido = EN_MEMORIA.get(clave);
    if (!pedido) {
      pedido = traer(juego, version);
      EN_MEMORIA.set(clave, pedido);
      pedido.catch(e => { EN_MEMORIA.delete(clave); anotarError("foto de un juego", e); });   // si falla, se vuelve a pedir la próxima vez
      if (EN_MEMORIA.size > 40) EN_MEMORIA.delete(EN_MEMORIA.keys().next().value!);
    }
    pedido.then(foto => { if (sigue) setR({ clave, foto }); }, () => {});
    return () => { sigue = false; };
  }, [clave, juego, version]);
  return version !== null && r.clave === clave ? r.foto : null;
}
