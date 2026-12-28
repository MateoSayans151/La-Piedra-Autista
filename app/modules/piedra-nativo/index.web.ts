/** En el navegador no hay nada de esto: ni sesión de la versión en Kotlin, ni ahorro de batería. */
export default {
  esPrueba: process.env.EXPO_PUBLIC_PRUEBA === "1",
  leerSesionVieja: (): Record<string, string> => ({}),
  borrarSesionVieja() {},
  bateriaFrenada: () => false,
  pedirBateria() {},
  copiar(_texto: string) {}   // en la web lo hace navegador.web.ts
};
