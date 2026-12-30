# La Piedra Autista

App de un grupo de amigos: juntadas, casas, juegos, fútbol y una pestaña de D&D con varios mundos, que se pueden conectar con Foundry VTT.

| Carpeta | Qué hay |
|---|---|
| `app/` | La app: React Native y TypeScript, con Expo. Android y web. |
| `LaPiedra-web/` | La versión web ya compilada, lista para Vercel. Se rehace con `npm run web:compilar`. |
| `supabase/` | La base (archivos SQL del 1 al 6, en orden; con el 6 instalado, los anteriores ya no hacen falta) y las funciones: la del Oráculo y la que manda los avisos a la web. |
| `android/` | La versión anterior, en Kotlin. |
| `trailer/` | El código del trailer. |
| `opcional-firebase/` | Avisos con Firebase. No se usa. |

Desde `app/`: `npm install`, `npm run tipos`, `npm run apk`, `npm run web:compilar` y `npm run publicar -- "Qué cambió"`, que controla, sube a GitHub y espera a Vercel.

Para armar el APK hacen falta `android/krabor.jks` y `android/firma.properties`. **No están en el repositorio y no hay que subirlos.**

En Vercel alcanza con importar el repositorio: `vercel.json` ya indica que se publica `LaPiedra-web`.

## Hombre Lobo

Juego del Arcade para 5 a 18 personas, cada una con su celular. Un integrante crea la sala y comparte un enlace (`…/#lobo=código`): los amigos que no son del grupo entran desde el navegador con un apodo, sin registrarse.

- La base es `supabase/9-lobo.sql`: necesita los archivos 1 a 6 y se puede repetir. Todo lo secreto se guarda y se resuelve ahí. `lobo_ver` arma lo que recibe cada celular: antes de agregarle algo, pensar quién lo puede saber.
- En la app, la conexión y las reglas escritas están en `app/src/lobo/`, y las pantallas en `app/src/pantallas/lobo/`. De noche la pantalla tiene que ser igual para todos los roles: lo propio de cada uno va solo en la carta, que se ve manteniendo apretado.
