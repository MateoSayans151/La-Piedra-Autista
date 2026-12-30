/**
 * Arma la versión web (la que usan los iPhone).
 *   npm run web:compilar             → ../LaPiedra-web, la carpeta lista para subir a Vercel
 *   npm run web:compilar:dragones    → ../Dragones-web, que es otro proyecto de Vercel
 *   npm run web:prueba               → compilado/web-prueba, conectada a un servidor de la PC (127.0.0.1:8787), y la deja abierta en http://127.0.0.1:8090
 *   npm run web:prueba:dragones      → compilado/web-prueba-dragones, abierta en http://127.0.0.1:8091
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const prueba = process.argv.includes("prueba"), dragones = process.argv.includes("dragones");
const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const carpeta = dragones ? "Dragones-web" : "LaPiedra-web", puerto = dragones ? 8091 : 8090;
const destino = prueba ? join(app, "compilado", dragones ? "web-prueba-dragones" : "web-prueba") : join(app, "..", carpeta);
const env = { ...process.env, EXPO_NO_TELEMETRY: "1", NODE_ENV: "production", CI: "1", KRABOR_APP: dragones ? "dragones" : "piedra" };
if (prueba) env.EXPO_PUBLIC_PRUEBA = "1"; else delete env.EXPO_PUBLIC_PRUEBA;

if (dragones) prepararDragones();

// La carpeta .vercel guarda a qué proyecto se publica: si está, se conserva
if (existsSync(destino)) for (const f of readdirSync(destino)) if (f !== ".vercel") rmSync(join(destino, f), { recursive: true });
// --clear: sin eso podría reusar partes compiladas para la otra variante
execFileSync("npx", ["expo", "export", "--platform", "web", "--clear", "--output-dir", `"${destino}"`], { cwd: app, env, stdio: "inherit", shell: true });
rmSync(join(destino, "metadata.json"), { force: true });

const configuracion = join(destino, "vercel.json");
const supabase = readFileSync(join(app, "src", "configuracion.ts"), "utf8").match(/url: "(https:[^"]+)"/)[1];
if (!readFileSync(configuracion, "utf8").includes(`connect-src ${supabase};`)) throw new Error("La dirección de Supabase de public/vercel.json no es la de src/configuracion.ts.");

if (prueba) {
  writeFileSync(configuracion, readFileSync(configuracion, "utf8").replace(supabase, "http://127.0.0.1:8787"));
  servir();
} else {
  controlar();
  // El proyecto de La Piedra publica desde la raíz del repositorio: el vercel.json de ahí le dice qué carpeta mostrar.
  // El de Dragones tiene como Root Directory su carpeta, así que lee el vercel.json de adentro. Los dos llevan las mismas cabeceras
  const { $schema, ...reglas } = JSON.parse(readFileSync(configuracion, "utf8"));
  const guardar = (donde, outputDirectory) => writeFileSync(donde, JSON.stringify({ $schema, framework: null, outputDirectory, ...reglas }, null, 2) + "\n");
  if (dragones) guardar(configuracion, "."); else guardar(join(app, "..", "vercel.json"), carpeta);
  console.log(`\nListo: ${destino}`);
}

/** Dragones usa la misma public/, con su nombre, sus colores y los archivos de public-dragones/ encima. */
function prepararDragones() {
  const publica = join(app, "compilado", "public-dragones");
  rmSync(publica, { recursive: true, force: true });
  cpSync(join(app, "public"), publica, { recursive: true });
  cpSync(join(app, "public-dragones"), publica, { recursive: true });
  const cambios = {
    "index.html": [["La Piedra", "Dragones"], ["#FFC91F", "#12151C"], ['status-bar-style" content="default"', 'status-bar-style" content="black"']],
    "avisos-sw.js": [["La Piedra", "Dragones"], ["Hay novedades en el grupo.", "Hay novedades en tus mundos."]]
  };
  for (const [archivo, pares] of Object.entries(cambios)) {
    let texto = readFileSync(join(publica, archivo), "utf8");
    for (const [antes, ahora] of pares) {
      if (!texto.includes(antes)) throw new Error(`public/${archivo} ya no dice «${antes}»: revisar scripts/web.mjs.`);
      texto = texto.replaceAll(antes, ahora);
    }
    writeFileSync(join(publica, archivo), texto);
  }
  env.EXPO_PUBLIC_FOLDER = "compilado/public-dragones";
}

/** Antes de publicar: que no haya quedado nada de la variante de prueba ni ninguna clave. */
function controlar() {
  const prohibido = [/127\.0\.0\.1:8787/, /10\.0\.2\.2/, /GEMINI/i, /service_role/, /sb_secret_/, /AIza[\w-]{20}/, /eyJhbGciOi/, /PRIVATE KEY/, /firma\.properties/, /\.jks/];
  for (const archivo of readdirSync(destino, { recursive: true, withFileTypes: true })) {
    if (!archivo.isFile()) continue;
    const ruta = join(archivo.parentPath, archivo.name);
    const texto = readFileSync(ruta, "latin1");
    const encontrado = prohibido.find(x => x.test(texto));
    if (encontrado) throw new Error(`No publicar: ${ruta} contiene ${encontrado}.`);
  }
}

/** Un servidor chiquito que manda las mismas cabeceras que Vercel. */
function servir() {
  const reglas = JSON.parse(readFileSync(configuracion, "utf8")).headers.map(r => ({ ...r, source: new RegExp(`^${r.source}$`) }));
  const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".txt": "text/plain", ".css": "text/css" };
  createServer((pedido, respuesta) => {
    const ruta = decodeURIComponent(new URL(pedido.url, "http://x").pathname);
    for (const r of reglas) if (r.source.test(ruta)) for (const { key, value } of r.headers) respuesta.setHeader(key, value);
    const archivo = normalize(join(destino, ruta === "/" ? "index.html" : ruta));
    if (!archivo.startsWith(destino + sep) || !tipos[extname(archivo)] || !existsSync(archivo)) return respuesta.writeHead(404).end("No existe");
    respuesta.writeHead(200, { "Content-Type": tipos[extname(archivo)] }).end(readFileSync(archivo));
  }).listen(puerto, "127.0.0.1", () => console.log(`\nAbierta en http://127.0.0.1:${puerto}`));
}
