import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { claveDeMini, comoImagen, recordar } from "../componentes/foto";
import { anotarError } from "../errores";
import { cuandoSeCierre } from "../estado";
import { ErrorNube, SinConexion, rpc } from "../nube";
import { pedirFotos } from "./nube";

/* ---------- Miniaturas: se piden de a tandas y quedan guardadas en el celular ---------- */

const POR_TANDA = 30;   // lo mismo que contesta la base
const minis = new Map<string, Promise<string | null>>();
let pedidas: { id: string; listo: (mini: string | null) => void; mal: (e: unknown) => void }[] = [];

function pedirMini(id: string) {
  return new Promise<string | null>((listo, mal) => {
    if (!pedidas.length) setTimeout(mandar, 30);   // junta las que se piden casi a la vez
    pedidas.push({ id, listo, mal });
  });
}
async function mandar() {
  const estas = pedidas;
  pedidas = [];
  for (let i = 0; i < estas.length; i += POR_TANDA) {
    const tanda = estas.slice(i, i + POR_TANDA);
    try {
      const r = await rpc<Record<string, string>>("piedra_fotos_minis", { p_ids: tanda.map(x => x.id) });
      for (const x of tanda) { if (r[x.id]) recordar(claveDeMini(x.id), r[x.id]); x.listo(r[x.id] ?? null); }
    } catch (e) { tanda.forEach(x => x.mal(e)); }
  }
}

function mini(id: string) {
  let m = minis.get(id);
  if (!m) {
    m = AsyncStorage.getItem(claveDeMini(id)).catch(() => null).then(guardada => guardada || pedirMini(id));
    minis.set(id, m);
    m.catch(e => { minis.delete(id); anotarError("miniaturas", e); });
    if (minis.size > 400) minis.delete(minis.keys().next().value!);
  }
  return m;
}

/** La miniatura lista para mostrar. Mientras carga es null. */
export function useMini(id: string): string | null {
  const [r, setR] = useState<{ id: string; uri: string | null }>({ id, uri: null });
  useEffect(() => {
    let sigue = true;
    mini(id).then(m => { if (sigue) setR({ id, uri: m && comoImagen(m) }); }, () => {});
    return () => { sigue = false; };
  }, [id]);
  return r.id === id ? r.uri : null;
}

/* ---------- La foto entera: viene de Google Drive y queda en memoria mientras la app está abierta ---------- */

const EN_MEMORIA = 12;
const enteras = new Map<string, Promise<string>>();

function entera(id: string) {
  let f = enteras.get(id);
  if (!f) {
    f = pedirFotos<{ foto: string }>("ver", { id }).then(r => comoImagen(r.foto));
    enteras.set(id, f);
    f.catch(e => { enteras.delete(id); anotarError("ver una foto", e); });
    if (enteras.size > EN_MEMORIA) enteras.delete(enteras.keys().next().value!);
  }
  return f;
}

export function useEntera(id: string): { uri: string | null; error: string | null; reintentar: () => void } {
  const [vez, setVez] = useState(0);
  const [r, setR] = useState<{ id: string; uri: string | null; error: string | null }>({ id, uri: null, error: null });
  useEffect(() => {
    let sigue = true;
    entera(id).then(uri => { if (sigue) setR({ id, uri, error: null }); },
      e => { if (sigue) setR({ id, uri: null, error: e instanceof ErrorNube || e instanceof SinConexion ? e.message : "No se pudo abrir la foto." }); });
    return () => { sigue = false; };
  }, [id, vez]);
  const mia = r.id === id;
  return { uri: mia ? r.uri : null, error: mia ? r.error : null, reintentar: () => { setR({ id, uri: null, error: null }); setVez(vez + 1); } };
}

export async function borrarFoto(id: string) {
  await pedirFotos("borrar", { id });
  minis.delete(id);
  enteras.delete(id);
  await AsyncStorage.removeItem(claveDeMini(id)).catch(() => {});
}

cuandoSeCierre(() => { minis.clear(); enteras.clear(); });
