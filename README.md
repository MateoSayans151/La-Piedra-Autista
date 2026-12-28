# La Piedra Autista

App de un grupo de amigos: juntadas, casas, juegos, fútbol y una pestaña de D&D conectada con Foundry VTT.

| Carpeta | Qué hay |
|---|---|
| `app/` | La app: React Native y TypeScript, con Expo. Android y web. |
| `LaPiedra-web/` | La versión web ya compilada, lista para Vercel. Se rehace con `npm run web:compilar`. |
| `supabase/` | La base (archivos SQL, en orden) y la función del Oráculo. |
| `android/` | La versión anterior, en Kotlin. |
| `trailer/` | El código del trailer. |
| `opcional-firebase/` | Avisos con Firebase. No se usa. |

Desde `app/`: `npm install`, `npm run tipos`, `npm run apk`, `npm run web:compilar`.

Para armar el APK hacen falta `android/krabor.jks` y `android/firma.properties`. **No están en el repositorio y no hay que subirlos.**

En Vercel: importar el repositorio con **Root Directory** `LaPiedra-web`, **Framework Preset** `Other` y sin comando de compilación.
