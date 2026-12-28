import type { ExpoConfig } from "expo/config";

/**
 * Configuración de la app. La carpeta android/ se genera a partir de este archivo: no hace falta editarla a mano.
 * Al sacar una versión nueva hay que subir `version` y `versionCode`.
 */
const config: ExpoConfig = {
  name: "La Piedra",
  slug: "la-piedra",
  version: "3.3.0",
  orientation: "portrait",
  platforms: ["android", "web"],
  web: { bundler: "metro", output: "single" },   // el resto de lo web (nombre, íconos, colores) está en public/
  icon: "./recursos/icono.png",
  userInterfaceStyle: "light",
  backgroundColor: "#FFC91F",   // lo que hay detrás de todo: se ve al arrancar, antes de la animación de entrada
  android: {
    package: "com.krabor.app",
    versionCode: 9,
    allowBackup: false,
    adaptiveIcon: { foregroundImage: "./recursos/icono-frente.png", backgroundColor: "#FFC91F" },
    predictiveBackGestureEnabled: false,
    permissions: ["ACCESS_NETWORK_STATE", "RECEIVE_BOOT_COMPLETED", "POST_NOTIFICATIONS", "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"],
    blockedPermissions: ["android.permission.SYSTEM_ALERT_WINDOW", "android.permission.RECORD_AUDIO"]
  },
  plugins: [
    ["expo-build-properties", { android: { minSdkVersion: 26, enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true } }],
    ["expo-notifications", { icon: "./recursos/icono-aviso.png", color: "#7A5700" }],
    ["expo-image-picker", { photosPermission: "Para poner la foto de un juego.", cameraPermission: "Para sacarle una foto a un juego.", microphonePermission: false }],
    "expo-background-task",
    "@react-native-community/datetimepicker",
    "./plugins/arranque.js",
    "./plugins/firma-y-prueba.js"
  ]
};

export default config;
