const { getDefaultConfig } = require("expo/metro-config");
const { join } = require("node:path");

/**
 * Del mismo código salen dos apps: La Piedra y Dragones. Lo propio de cada una está en src/apps/<app>, y el resto del
 * código lo pide como "@app/…". Acá se decide de qué carpeta sale: así cada app lleva solamente sus pantallas.
 */
const app = process.env.KRABOR_APP === "dragones" ? "dragones" : "piedra";

const config = getDefaultConfig(__dirname);
config.resolver.resolveRequest = (contexto, nombre, plataforma) =>
  contexto.resolveRequest(contexto, nombre.startsWith("@app/") ? join(__dirname, "src", "apps", app, nombre.slice(5)) : nombre, plataforma);

module.exports = config;
