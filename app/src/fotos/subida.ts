import type { ImagePickerAsset } from "expo-image-picker";
import { useSyncExternalStore } from "react";
import { aJpeg } from "../componentes/achicar";
import { claveDeMini, recordar } from "../componentes/foto";
import { anotarError } from "../errores";
import { actualizar, avisar, cuandoSeCierre } from "../estado";
import { ErrorNube, SinConexion, haySesion } from "../nube";
import { pedirFotos } from "./nube";

/**
 * Las fotos que se están subiendo. Van de a una y siguen aunque se cambie de pantalla, no si se cierra la app: enteras no entran en lo que se puede guardar.
 * Si se corta internet se reintenta solo. Cada foto lleva su propio id, así repetir el envío no la duplica.
 */
export type Subiendo = { id: string; juntada: string; error: string | null };   // error: no se pudo y hay que decidir qué hacer
type EnCola = Subiendo & { uri: string; ancho: number; alto: number; lista?: { foto: string; mini: string } };
export type Cola = { fotos: Subiendo[]; hechas: number; esperandoInternet: boolean };

/** Lado más largo y calidad. Se prueba en orden hasta que pese lo buscado. */
const MEDIDAS = [[2000, 0.75], [2000, 0.55], [1600, 0.55], [1280, 0.5]];
const BUSCADO = 930_000, TOPE = 2_300_000;   // letras en base64: unos 700 KB, y lo máximo que acepta la función
const MINI = 320, TOPE_MINI = 55_000;
const ESPERAS = [3, 6, 12, 30, 60];         // segundos entre intentos
const INTENTOS_GOOGLE = 4;                   // si internet anda pero Google no contesta, no se insiste para siempre

export const DE_UNA_VEZ = 20;

let cola: EnCola[] = [];
let hechas = 0;
let esperandoInternet = false;
let trabajando = false;
let despertar: (() => void) | null = null;
let foto: Cola = { fotos: [], hechas: 0, esperandoInternet: false };
const oyentes = new Set<() => void>();

function contar() { foto = { fotos: cola, hechas, esperandoInternet }; oyentes.forEach(o => o()); }
export const useSubidas = () => useSyncExternalStore(o => { oyentes.add(o); return () => oyentes.delete(o); }, () => foto);

function idNuevo() {
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = b.map(x => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function subirFotos(juntada: string, elegidas: ImagePickerAsset[]) {
  const imagenes = elegidas.filter(a => a.type !== "video");
  if (imagenes.length < elegidas.length) avisar("Por ahora se pueden subir fotos, no videos.");
  else if (imagenes.length > DE_UNA_VEZ) avisar(`Se suben de a ${DE_UNA_VEZ}: elegí las demás después.`);
  cola = [...cola, ...imagenes.slice(0, DE_UNA_VEZ).map(a => ({ id: idNuevo(), juntada, error: null, uri: a.uri, ancho: a.width, alto: a.height }))];
  contar();
  void trabajar();
}
/** Vuelve a probar con las que fallaron en una juntada. */
export function reintentar(juntada: string) {
  cola = cola.map(f => f.juntada === juntada && f.error ? { ...f, error: null } : f);
  contar();
  despertar?.();
  void trabajar();
}
/** Saca de la cola las que fallaron en una juntada. */
export function descartar(juntada: string) {
  cola = cola.filter(f => f.juntada !== juntada || !f.error);
  if (!cola.length) hechas = 0;
  contar();
}
cuandoSeCierre(() => { cola = []; hechas = 0; esperandoInternet = false; contar(); despertar?.(); });

async function preparar(f: EnCola) {
  let mejor: Awaited<ReturnType<typeof aJpeg>> | null = null;
  for (const [lado, calidad] of MEDIDAS) {
    mejor = await aJpeg(f.uri, f.ancho, f.alto, lado, calidad);
    if (mejor.base64 && mejor.base64.length <= BUSCADO) break;
  }
  if (!mejor?.base64 || mejor.base64.length > TOPE) throw new Error("La foto no se pudo achicar lo suficiente.");
  let mini = "";
  for (const calidad of [0.6, 0.3]) {
    mini = (await aJpeg(mejor.uri, mejor.ancho, mejor.alto, MINI, calidad)).base64;
    if (mini && mini.length <= TOPE_MINI) return { foto: mejor.base64, mini };
  }
  throw new Error("La miniatura no se pudo achicar lo suficiente.");
}

const dormir = (segundos: number) => new Promise<void>(r => {
  const t = setTimeout(listo, segundos * 1000);
  function listo() { clearTimeout(t); despertar = null; r(); }
  despertar = listo;
});

async function trabajar() {
  if (trabajando) return;
  trabajando = true;
  try {
    for (let f = cola.find(x => !x.error); f; f = cola.find(x => !x.error)) await una(f);
  } finally { trabajando = false; }
  if (!cola.length && hechas) {
    avisar(hechas === 1 ? "Foto subida." : `${hechas} fotos subidas.`);
    hechas = 0;
    contar();
  }
}

async function una(f: EnCola) {
  const sigue = () => cola.some(x => x.id === f.id);
  const fallo = (error: string) => { cola = cola.map(x => x.id === f.id ? { ...x, error } : x); esperandoInternet = false; contar(); };
  if (!f.lista) {
    try { f.lista = await preparar(f); }
    catch (e) { anotarError("preparar una foto", e); fallo("No se pudo usar esa foto. Probá con otra."); return; }
  }
  for (let vez = 0, deGoogle = 0; sigue(); vez++) {
    try {
      await pedirFotos("subir", { id: f.id, juntada: f.juntada, ...f.lista });
      if (!sigue()) return;
      recordar(claveDeMini(f.id), f.lista.mini);
      cola = cola.filter(x => x.id !== f.id);
      hechas++;
      esperandoInternet = false;
      contar();
      actualizar();
      return;
    } catch (e) {
      if (!haySesion()) return;
      const pista = e instanceof ErrorNube ? e.pista : "";
      const enCurso = pista === "en_curso" || pista === "tarde";   // un intento anterior puede haber llegado: se espera a ver cómo terminó
      if (!(e instanceof SinConexion) && !enCurso && !(pista === "reintentar" && ++deGoogle < INTENTOS_GOOGLE)) {
        anotarError("subir una foto", e);
        fallo(e instanceof ErrorNube ? e.message : "Algo salió mal. Probá de nuevo.");
        return;
      }
      if (enCurso && vez > 12) { fallo("Google Drive no contestó. Probá de nuevo en un rato."); return; }
      esperandoInternet = e instanceof SinConexion;
      contar();
      await dormir(enCurso ? 10 : ESPERAS[Math.min(vez, ESPERAS.length - 1)]);
    }
  }
}
