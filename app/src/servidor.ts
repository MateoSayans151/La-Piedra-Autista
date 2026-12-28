import PiedraNativo from "../modules/piedra-nativo";
import { SUPABASE } from "./configuracion";

/** Con qué servidor habla la app de Android. La variante de prueba usa uno de la PC (10.0.2.2 es la PC vista desde el emulador). */
export const { url, llave } = PiedraNativo.esPrueba ? { url: "http://10.0.2.2:8787", llave: "pub" } : SUPABASE;
