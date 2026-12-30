/**
 * Sube los cambios a GitHub y espera a que Vercel los publique. Son dos webs, La Piedra y Dragones, y van siempre juntas.
 *   npm run publicar -- "Qué cambió"     → controla, compila las webs si hace falta, sube y comprueba las páginas
 *   npm run publicar -- --revisar        → solo controla y muestra qué se subiría. No cambia ni sube nada
 * Si algo falla, se frena antes de subir.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), ".."), raiz = join(app, "..");
const args = process.argv.slice(2), revisar = args.includes("--revisar"), mensaje = args.filter(a => a !== "--revisar").join(" ").trim();
const direcciones = readFileSync(join(app, "src", "configuracion.ts"), "utf8");
const direccion = clave => direcciones.match(new RegExp(`^\\s*${clave}: "(https:[^"]+)"`, "m"))?.[1];
const WEBS = [
  { nombre: "La Piedra", carpeta: "LaPiedra-web", compilar: "web:compilar", web: direccion("piedra") },
  { nombre: "Dragones", carpeta: "Dragones-web", compilar: "web:compilar:dragones", web: direccion("dragones") }
];

const git = (...a) => execFileSync("git", ["-c", "core.quotepath=off", ...a], { cwd: raiz, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1e8 });
const npm = guion => execFileSync("npm", ["run", guion], { cwd: app, stdio: "inherit", shell: true });
const lista = t => t.split("\0").filter(Boolean);
const frenar = motivo => { console.error(`\nNO SE PUBLICÓ: ${motivo}`); process.exit(1); };

/** Todo lo que es distinto de GitHub: lo confirmado sin subir, lo modificado y lo nuevo. */
const cambios = () => [...new Set([...lista(git("diff", "--name-only", "-z", "origin/main")), ...lista(git("ls-files", "--others", "--exclude-standard", "-z"))])];

/** El repositorio puede ser público: que no se vaya ninguna clave. Nunca muestra lo que encontró, solo dónde. */
function controlarSecretos(archivos) {
  const nombres = /\.(jks|keystore|p12|p8|pem|apk)$|(^|\/)(firma|local)\.properties$|(^|\/)\.env|google-services\.json$/i;
  const claves = [/AIza[\w-]{30}/, /sb_secret_[\w-]{10}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /eyJhbGciOi[\w-]{10,}\.[\w-]{20,}/, /gh[pousr]_\w{30}/, /github_pat_\w{30}/, /sk-[\w-]{30}/];
  const firma = join(raiz, "android", "firma.properties");
  const propias = existsSync(firma) ? readFileSync(firma, "utf8").split(/\r?\n/).filter(l => /^\s*[^#=]*(clave|pass|secret)[^=]*=/i.test(l)).map(l => l.slice(l.indexOf("=") + 1).trim()).filter(v => v.length >= 6) : [];
  for (const f of archivos) {
    if (nombres.test(f)) frenar(`${f} no tiene que ir al repositorio.`);
    const ruta = join(raiz, f);
    if (!existsSync(ruta)) continue;   // se borró
    if (statSync(ruta).size > 20e6) frenar(`${f} pesa más de 20 MB.`);
    const texto = readFileSync(ruta, "latin1");
    if (claves.some(c => c.test(texto)) || propias.some(v => texto.includes(v))) frenar(`${f} parece tener una clave adentro.`);
  }
}

if (!revisar && !mensaje) frenar('falta contar qué cambió: npm run publicar -- "Qué cambió"');
if (git("branch", "--show-current").trim() !== "main") frenar("no estás en la rama main.");
git("fetch", "-q", "origin");
if (git("rev-list", "--count", "HEAD..origin/main").trim() !== "0") frenar("GitHub tiene cambios que no están en esta PC. Hay que traerlos primero.");

let archivos = cambios();
if (!archivos.length) { console.log("No hay nada nuevo para publicar."); process.exit(0); }
controlarSecretos(archivos);
if (archivos.some(f => f.startsWith("app/"))) {
  npm("tipos");
  if (!revisar) { for (const w of WEBS) npm(w.compilar); archivos = cambios(); controlarSecretos(archivos); }
}
console.log(`\n${archivos.length} archivos:\n${archivos.map(f => `  ${f}`).join("\n")}`);

const aMano = archivos.filter(f => /^supabase\/.*\.(sql|ts)$/.test(f));
const tocaAndroid = archivos.some(f => /^app\/(src|modules|plugins|recursos|recursos-dragones|index\.ts|metro\.config\.js|app\.config\.ts|package\.json)/.test(f) && !/\.web\.tsx?$/.test(f));
const pendientes = [
  ...aMano.map(f => `SUPABASE, a mano: ${f}`),
  ...(tocaAndroid ? ["ANDROID: estos cambios llegan recién con un APK nuevo (npm run apk y npm run apk:dragones)"] : [])
];

if (revisar) console.log("\nSolo se revisó: no se subió nada.");
else {
  git("add", "-A");
  if (git("diff", "--cached", "--name-only").trim()) git("commit", "-q", "-m", mensaje, ...(process.env.COAUTOR ? ["-m", `Co-Authored-By: ${process.env.COAUTOR}`] : []));
  git("push", "-q", "origin", "main");
  git("fetch", "-q", "origin");
  if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) frenar("GitHub no quedó igual a esta PC.");
  console.log(`\nGitHub al día: ${git("log", "-1", "--format=%h %s").trim()}`);
  for (const w of WEBS) await comprobarWeb(w);
}
if (pendientes.length) console.log(`\nFALTA:\n${pendientes.map(p => `  ${p}`).join("\n")}`);

/** Espera hasta 3 minutos a que la página muestre el código recién compilado. Si esa web todavía no tiene dirección, lo cuenta y sigue. */
async function comprobarWeb({ nombre, carpeta, web: WEB }) {
  if (!WEB) return pendientes.push(`VERCEL: ${nombre} todavía no tiene dirección en app/src/configuracion.ts. Los pasos están en el README`);
  const codigo = basename(readdirSync(join(raiz, carpeta, "_expo", "static", "js", "web")).find(f => f.endsWith(".js")));
  const pedir = ruta => fetch(`${WEB}/${ruta}`, { cache: "no-store", signal: AbortSignal.timeout(10000) }).catch(() => null);
  for (const fin = Date.now() + 180000; Date.now() < fin; await new Promise(r => setTimeout(r, 4000))) {
    const r = await pedir("");
    if (!r?.ok || !(await r.text()).includes(codigo)) continue;
    if (!(await pedir(`_expo/static/js/web/${codigo}`))?.ok) continue;
    if (!r.headers.get("content-security-policy")) frenar("la web se actualizó, pero sin las cabeceras de seguridad: revisar vercel.json.");
    if ((await pedir("README.md"))?.ok) frenar("la web está mostrando el repositorio entero: revisar outputDirectory en vercel.json.");
    console.log(`Vercel al día: ${nombre}, ${WEB}`);
    return;
  }
  console.error(`\nATENCIÓN: se subió a GitHub, pero en 3 minutos ${WEB} no mostró la versión nueva. Mirar Deployments en Vercel.`);
  process.exitCode = 1;
}
