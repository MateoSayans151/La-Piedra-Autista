import { SUPABASE } from "./configuracion";

/** Igual que servidor.ts, para la versión web. EXPO_PUBLIC_PRUEBA se reemplaza al compilar: en la de verdad, la de prueba ni figura. */
export const { url, llave } = process.env.EXPO_PUBLIC_PRUEBA === "1" ? { url: "http://127.0.0.1:8787", llave: "pub" } : SUPABASE;
