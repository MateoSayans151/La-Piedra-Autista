/**
 * Arma el archivo para instalar en el celular.
 *   npm run apk          → ../LaPiedra.apk (la app de verdad, para celulares)
 *   npm run apk:prueba   → compilado/prueba.apk (se conecta a un servidor de la PC, para el emulador)
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const prueba = process.argv.includes("prueba");
const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const android = join(app, "android");
const sdk = process.env.ANDROID_HOME ?? join(process.env.LOCALAPPDATA ?? homedir(), "Android", "Sdk");
const java = existsSync("C:/Program Files/Android/Android Studio/jbr") ? "C:/Program Files/Android/Android Studio/jbr" : process.env.JAVA_HOME;
const env = { ...process.env, ANDROID_HOME: sdk, JAVA_HOME: java, EXPO_NO_TELEMETRY: "1", NODE_ENV: "production", CI: "1" };
if (prueba) env.KRABOR_PRUEBA = "1"; else delete env.KRABOR_PRUEBA;
const correr = (programa, args, cwd) => execFileSync(programa, args, { cwd, env, stdio: "inherit", shell: true });

// La carpeta android/ se genera de nuevo solo si cambió algo de lo que depende: así compilar tarda mucho menos.
const deQueDepende = ["app.config.ts", "package-lock.json", ...["plugins", "recursos"].flatMap(d => readdirSync(join(app, d)).map(f => `${d}/${f}`))];
const huella = createHash("sha256").update(Buffer.concat(deQueDepende.map(f => readFileSync(join(app, f))))).digest("hex");
const archivoHuella = join(android, ".huella");
if (!existsSync(archivoHuella) || readFileSync(archivoHuella, "utf8") !== huella) {
  correr("npx", ["expo", "prebuild", "--platform", "android", "--no-install"], app);
  writeFileSync(archivoHuella, huella);
}
writeFileSync(join(android, "local.properties"), `sdk.dir=${sdk.replaceAll("\\", "/")}\n`);
correr(`"${join(android, process.platform === "win32" ? "gradlew.bat" : "gradlew")}"`,
  ["assembleRelease", `-PreactNativeArchitectures=${prueba ? "x86_64" : "arm64-v8a"}`, "--console=plain", "-q"], android);

const destino = prueba ? join(app, "compilado", "prueba.apk") : join(app, "..", "LaPiedra.apk");
mkdirSync(dirname(destino), { recursive: true });
copyFileSync(join(android, "app/build/outputs/apk/release/app-release.apk"), destino);
console.log(`\nListo: ${destino}`);
