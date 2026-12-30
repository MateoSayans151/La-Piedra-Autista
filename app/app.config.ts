import type { ExpoConfig } from "expo/config";

/**
 * Configuración de las dos apps que salen de este código. Con KRABOR_APP=dragones es Dragones; si no, La Piedra (lo ponen los
 * programas de scripts/, no hace falta hacerlo a mano). La carpeta android/ se genera a partir de este archivo: no se edita.
 * Al sacar una versión nueva de una app hay que subir su `version` y su `versionCode`. Son independientes.
 */
const APPS = {
  piedra: {
    name: "La Piedra", slug: "la-piedra", version: "4.0.0", versionCode: 10, package: "com.krabor.app",
    recursos: "./recursos", fondo: "#FFC91F", acento: "#7A5700", oscura: false
  },
  dragones: {
    name: "Dragones", slug: "dragones", version: "1.0.0", versionCode: 1, package: "com.krabor.dragones",
    recursos: "./recursos-dragones", fondo: "#12151C", acento: "#E3A857", oscura: true
  }
};
const esDragones = process.env.KRABOR_APP === "dragones";
const app = esDragones ? APPS.dragones : APPS.piedra;

// Las fotos son de los juegos y las juntadas: Dragones no las usa, así que tampoco pide permiso para eso
const FOTOS = ["CAMERA", "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE"].map(p => `android.permission.${p}`);

const config: ExpoConfig = {
  name: app.name,
  slug: app.slug,
  version: app.version,
  orientation: "portrait",
  platforms: ["android", "web"],
  web: { bundler: "metro", output: "single" },   // el resto de lo web (nombre, íconos, colores) está en public/ y public-dragones/
  icon: `${app.recursos}/icono.png`,
  userInterfaceStyle: "light",
  backgroundColor: app.fondo,   // lo que hay detrás de todo: se ve al arrancar, antes de la animación de entrada
  experiments: { tsconfigPaths: false },   // "@app/…" lo resuelve metro.config.js; el de tsconfig.json es solo para el editor
  android: {
    package: app.package,
    versionCode: app.versionCode,
    allowBackup: false,
    adaptiveIcon: { foregroundImage: `${app.recursos}/icono-frente.png`, backgroundColor: app.fondo },
    predictiveBackGestureEnabled: false,
    permissions: ["ACCESS_NETWORK_STATE", "RECEIVE_BOOT_COMPLETED", "POST_NOTIFICATIONS", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"],
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW", "android.permission.RECORD_AUDIO", ...(esDragones ? FOTOS : [])]
  },
  plugins: [
    ["expo-build-properties", { android: { minSdkVersion: 26, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true } }],
    ["expo-notifications", { icon: `${app.recursos}/icono-aviso.png`, color: app.acento }],
    ...(esDragones ? [] : [["expo-image-picker", { photosPermission: "Para poner la foto de un juego o subir las de una juntada.", cameraPermission: "Para sacar fotos de un juego o de una juntada.", microphonePermission: false }] as [string, object]]),
    "expo-background-task",
    "@react-native-community/datetimepicker",
    ["./plugins/arranque.js", { oscura: app.oscura }],
    "./plugins/firma-y-prueba.js"
  ]
};

export default config;
