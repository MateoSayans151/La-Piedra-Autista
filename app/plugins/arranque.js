const { withAndroidStyles, AndroidConfig } = require("expo/config-plugins");

/**
 * La pantalla que Android muestra mientras carga la app: lisa y del color de `backgroundColor` (app.config.ts).
 * Es el mismo fondo con el que empieza la animación de entrada (el Entrada.tsx de cada app), así no se nota el cambio.
 * Android 12 en adelante pondría el ícono en el centro; se lo saca porque la piedra o el dado tienen que entrar en la animación.
 */
module.exports = (config, { oscura }) => withAndroidStyles(config, c => {
  const parent = { name: "Theme.App.SplashScreen", parent: "AppTheme" };
  const poner = (estilos, name, value, targetApi, grupo = parent) => AndroidConfig.Styles.assignStylesValue(estilos, { add: true, parent: grupo, name, value, targetApi });
  // La hora y la batería, legibles desde el primer momento: oscuras en La Piedra y claras en Dragones. Después las maneja el StatusBar de cada pantalla.
  let estilos = poner(c.modResults, "android:windowLightStatusBar", oscura ? "false" : "true", undefined, AndroidConfig.Styles.getAppThemeGroup());
  estilos = poner(estilos, "android:windowBackground", "@color/activityBackground");
  estilos = poner(estilos, "android:windowSplashScreenBackground", "@color/activityBackground", "31");
  estilos = poner(estilos, "android:windowSplashScreenAnimatedIcon", "@android:color/transparent", "31");
  c.modResults = estilos;
  return c;
});
