import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { anotarError } from "../errores";
import { fallo, useEstado } from "../estado";
import { ErrorNube, SinConexion, leerPagina, rpc, rpcGuardando } from "../nube";
import { usePaleta } from "../tema";
import { Chico, Vacio } from "./basicos";

export type Carga<T> = { valor: T | null; cargando: boolean; error: string | null };

const ESPERANDO = { valor: null, cargando: true, error: null };

/** Pide datos a la base. Muestra primero lo guardado en el celular y después lo actualiza. Con `guardar` en false no deja nada en el celular. */
export function useCarga<T>(nombre: string, args: Record<string, unknown> = {}, guardar = true): Carga<T> {
  const version = useEstado(e => e.version);
  const clave = nombre + JSON.stringify(args);
  const [r, setR] = useState<Carga<T> & { clave: string }>({ ...ESPERANDO, clave });
  const actual = r.clave === clave ? r : { ...ESPERANDO, clave };
  const ultimo = useRef(actual);
  ultimo.current = actual;

  useEffect(() => {
    let sigue = true;
    const poner = (c: Carga<T>) => { if (sigue) setR({ ...c, clave }); };
    (async () => {
      if (guardar && ultimo.current.valor === null) {
        const viejo = await leerPagina<T>(nombre, args);
        if (viejo !== null) poner({ valor: viejo, cargando: true, error: null });
      }
      try { poner({ valor: await (guardar ? rpcGuardando<T> : rpc<T>)(nombre, args), cargando: false, error: null }); }
      catch (e) {
        if (!sigue) return;
        if (e instanceof ErrorNube && (e.sinSesion || e.sinDnd)) await fallo(nombre, e); else anotarError(nombre, e);
        poner({ valor: ultimo.current.valor, cargando: false, error: e instanceof ErrorNube || e instanceof SinConexion ? e.message : "Algo salió mal." });
      }
    })();
    return () => { sigue = false; };
  }, [clave, version]);   // `args` ya está dentro de `clave`

  return actual;
}

/** Resuelve los estados de una carga: esperando, error, vacío o contenido. */
export function Segun<T>({ carga, vacio, children }: { carga: Carga<T>; vacio: string; children: (valor: T) => ReactNode }) {
  const p = usePaleta();
  const { valor, cargando, error } = carga;
  if (valor === null || (Array.isArray(valor) && valor.length === 0)) {
    return cargando ? <Esperando /> : <Vacio texto={error ?? vacio} />;
  }
  return (
    <View style={{ flex: 1 }}>
      {error && <Chico style={{ backgroundColor: p.panelAlto, paddingHorizontal: 16, paddingVertical: 8 }}>{`${error} Mostrando lo último guardado.`}</Chico>}
      {children(valor)}
    </View>
  );
}

export function Esperando() {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><ActivityIndicator size="large" color={usePaleta().acento} accessibilityLabel="Cargando" /></View>;
}
