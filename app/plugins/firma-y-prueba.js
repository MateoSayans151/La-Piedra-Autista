const { withAppBuildGradle, withAndroidManifest, withGradleProperties, withAndroidStyles, AndroidConfig } = require("expo/config-plugins");

const MARCA = "// --- La Piedra: firma y variante de prueba ---";

/**
 * Cuatro ajustes al proyecto Android que genera Expo:
 * 1. Firma la app con la misma llave de siempre (android/firma.properties de la versión en Kotlin), para poder
 *    instalarla encima. Las claves se leen al compilar y no se copian acá.
 * 2. Variante de prueba: con KRABOR_PRUEBA=1 el paquete termina en .prueba (se instala aparte de la app de verdad) y puede hablar con un servidor de la PC.
 * 3. En Windows las rutas largas cortan la compilación: se le pide a CMake que use nombres cortos.
 * 4. El calendario y el reloj de Android salen claros y con el dorado de La Piedra, también en Dragones: en el tema oscuro los días no se leen.
 */
const extra = `
${MARCA}
def esPrueba = System.getenv("KRABOR_PRUEBA") == "1"
def carpetaFirma = rootProject.file("../../android")
def firma = new Properties()
def archivoFirma = new File(carpetaFirma, "firma.properties")
if (archivoFirma.exists()) archivoFirma.withInputStream { firma.load(it) }

android {
    if (esPrueba) defaultConfig.applicationIdSuffix ".prueba"
    defaultConfig.manifestPlaceholders.put("permiteHttp", esPrueba ? "true" : "false")
    if (!firma.isEmpty()) {
        signingConfigs {
            krabor {
                storeFile new File(carpetaFirma, firma.getProperty("archivo"))
                storePassword firma.getProperty("clave")
                keyAlias firma.getProperty("alias")
                keyPassword firma.getProperty("clave")
            }
        }
        buildTypes.release.signingConfig signingConfigs.krabor
    }
}
`;

module.exports = config => {
  config = withAppBuildGradle(config, c => {
    if (!c.modResults.contents.includes(MARCA)) c.modResults.contents += extra;
    return c;
  });
  config = withGradleProperties(config, c => {
    c.modResults.push({ type: "property", key: "expo.android.cmakeObjectPathMax", value: "240" });
    return c;
  });
  config = withAndroidStyles(config, c => {
    const { assignStylesValue, getAppThemeGroup } = AndroidConfig.Styles;
    const dialogo = { name: "DialogoPiedra", parent: "Theme.AppCompat.Light.Dialog.Alert" };
    let estilos = assignStylesValue(c.modResults, { add: true, parent: dialogo, name: "colorAccent", value: "#7A5700" });
    for (const name of ["android:datePickerDialogTheme", "android:timePickerDialogTheme"])
      estilos = assignStylesValue(estilos, { add: true, parent: getAppThemeGroup(), name, value: "@style/DialogoPiedra" });
    c.modResults = estilos;
    return c;
  });
  return withAndroidManifest(config, c => {
    c.modResults.manifest.application[0].$["android:usesCleartextTraffic"] = "${permiteHttp}";
    return c;
  });
};
