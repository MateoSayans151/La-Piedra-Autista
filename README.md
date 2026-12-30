# La Piedra Autista y Dragones

Dos apps que salen del mismo código y usan la misma base, cada una con sus personas:

- **La Piedra Autista:** la app de un grupo de amigos. Juntadas, casas, juegos, fútbol y un arcade.
- **Dragones:** los mundos de D&D. Reuniones, personajes, wiki y Oráculo, con o sin Foundry VTT. Se entra con un código que da el DM; cada código abre un solo mundo.

| Carpeta | Qué hay |
|---|---|
| `app/` | El código: React Native y TypeScript, con Expo. Android y web. |
| `LaPiedra-web/`, `Dragones-web/` | Las versiones web ya compiladas, listas para Vercel. No se editan: se rehacen al compilar. |
| `supabase/` | La base (archivos SQL en orden; el 7 separa las dos apps y, con él instalado, los anteriores ya no se corren) y las funciones: la del Oráculo y la que manda los avisos a la web. |
| `android/` | La versión anterior, en Kotlin. |
| `trailer/` | El código del trailer. |
| `opcional-firebase/` | Avisos con Firebase. No se usa. |

## Cómo se reparten las dos apps

Lo propio de cada una está en `app/src/apps/piedra` y `app/src/apps/dragones`: sus textos, su navegación y su animación de entrada. El código compartido lo pide como `@app/…`, y al compilar `metro.config.js` elige la carpeta. Así ninguna lleva las pantallas de la otra. Las versiones están en `app/app.config.ts` y son independientes.

## Comandos

Desde `app/`, después de `npm install`:

| La Piedra | Dragones | Para qué |
|---|---|---|
| `npm run apk` | `npm run apk:dragones` | El archivo para instalar en Android |
| `npm run web:compilar` | `npm run web:compilar:dragones` | La versión web |
| `npm run apk:prueba` y `web:prueba` | `npm run apk:dragones:prueba` y `web:prueba:dragones` | Versiones que hablan con un servidor de la PC |

`npm run tipos` revisa las dos. `npm run publicar -- "Qué cambió"` controla, compila las dos webs, sube a GitHub y espera a Vercel.

Para armar los APK hacen falta `android/krabor.jks` y `android/firma.properties`. **No están en el repositorio y no hay que subirlos.**

## Vercel

Son dos proyectos conectados a este mismo repositorio:

- **La Piedra:** Root Directory vacío. El `vercel.json` de la raíz indica que se publica `LaPiedra-web`.
- **Dragones:** Root Directory `Dragones-web`. Usa el `vercel.json` de esa carpeta y no mira el de la raíz.

Para crear el de Dragones:

1. En Vercel, **Add New… → Project** e importá este repositorio otra vez.
2. En **Project Name** poné el nombre que quieras: con eso se arma la dirección.
3. En **Root Directory** tocá **Edit**, elegí `Dragones-web` y confirmá.
4. **Framework Preset:** Other. Lo demás queda como está. Tocá **Deploy**.
5. Copiá la dirección que te da en `app/src/configuracion.ts`, en `dragones: ""`, sin barra al final.
6. Volvé a armar `Dragones.apk`, para que los códigos que se mandan desde Android lleven el enlace, y publicá.

Mientras la dirección esté vacía todo anda igual: Dragones comparte solo el código, y `publicar` avisa que falta.

## Arcade

La base es `supabase/8-arcade.sql`: necesita los archivos 1 a 6 y se puede repetir. Trae las preguntas de la trivia. Cada juego está en `app/src/pantallas/arcade/`.

## Hombre Lobo

Juego del Arcade para 5 a 18 personas, cada una con su celular. Un integrante crea la sala y comparte un enlace (`…/#lobo=código`): los amigos que no son del grupo entran desde el navegador con un apodo, sin registrarse.

- La base es `supabase/9-lobo.sql`: necesita los archivos 1 a 6 y se puede repetir. Todo lo secreto se guarda y se resuelve ahí. `lobo_ver` arma lo que recibe cada celular: antes de agregarle algo, pensar quién lo puede saber.
- En la app, la conexión y las reglas escritas están en `app/src/lobo/`, y las pantallas en `app/src/pantallas/lobo/`. De noche la pantalla tiene que ser igual para todos los roles: lo propio de cada uno va solo en la carta, que se ve manteniendo apretado.

## Fotos de las juntadas

Desde que empieza, una juntada figura «En curso» durante 8 horas (`app/src/momento.ts`) y se le pueden subir fotos, también después. Las fotos quedan en el Google Drive de quien administra, en «La Piedra Autista», con una carpeta por juntada. Nunca se comparten: se ven solo desde la app.

- La base es `supabase/10-fotos.sql`: necesita los archivos 1 a 6 y se puede repetir. Guarda quién subió cada foto y una miniatura, no la foto entera.
- La función `supabase/functions/piedra-fotos` le pregunta a la base si la persona puede, y recién entonces habla con Google. Usa dos secretos de Supabase: `FOTOS_SCRIPT_URL` y `FOTOS_SCRIPT_CLAVE`. Va con «Verify JWT» apagado.
- `google-drive/Fotos.gs` es el programa que corre en Google. Los pasos para instalarlo están al principio del archivo.
- En la app, la subida está en `app/src/fotos/`. Cada foto se achica en el celular, sin la ubicación, y lleva un id propio: repetir el envío no la duplica.
