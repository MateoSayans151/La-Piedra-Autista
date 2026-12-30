/**
 * La Piedra Autista: guarda las fotos de las juntadas en TU Google Drive.
 *
 *   Mi unidad / La Piedra Autista / 2027-01-08 Noche de juegos / 2027-01-08 22.15 Ana 1a2b3c4d.jpg
 *
 * Se instala una sola vez:
 *   1. Entrá a https://script.google.com con tu cuenta → Nuevo proyecto. Borrá lo que haya y pegá todo este archivo. Guardá.
 *   2. Arriba, elegí la función «preparar» y tocá Ejecutar. Google pide permiso y avisa que no verificó la app: es la tuya.
 *      Tocá «Configuración avanzada» → «Ir a … (no seguro)» → Permitir.
 *   3. Abajo, en el registro, tiene que decir «Todo bien» y mostrar la CLAVE. Copiala: va en Supabase, en el secreto FOTOS_SCRIPT_CLAVE.
 *   4. Implementar → Nueva implementación → tipo «Aplicación web» → Ejecutar como: «Yo» → Quién tiene acceso: «Cualquier usuario»
 *      (la opción que NO dice «con una cuenta de Google») → Implementar.
 *      Copiá la URL que termina en /exec: va en Supabase, en el secreto FOTOS_SCRIPT_URL.
 *
 * «Cualquier usuario» deja que Supabase le hable al script, pero sin la clave no hace nada. Las fotos y las carpetas quedan privadas: nunca se comparten.
 * No le mandes la clave a nadie. Si se te escapa: ejecutá «cambiarClave» y poné la nueva en Supabase.
 */

/** Pide los permisos, crea la carpeta y la clave, y prueba guardar, leer y borrar una foto. Se puede ejecutar las veces que quieras. */
function preparar() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('marca')) p.setProperty('marca', azar_());
  if (!p.getProperty('clave')) p.setProperty('clave', azar_());
  const prueba = Utilities.getUuid();
  const datos = '/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';
  const r = guardar_({ foto: prueba, juntada: 'prueba', carpeta: 'Prueba (se puede borrar)', nombre: prueba + '.jpg', datos: datos });
  if (leer_({ foto: prueba, archivo: r.archivo }).datos !== datos) throw new Error('La foto de prueba no volvió igual.');
  borrar_({ foto: prueba, archivo: r.archivo });
  DriveApp.getFolderById(JSON.parse(p.getProperty('juntada:prueba')).id).setTrashed(true);
  p.deleteProperty('juntada:prueba');
  Logger.log('Todo bien. Esta es la CLAVE para el secreto FOTOS_SCRIPT_CLAVE de Supabase:\n\n' + p.getProperty('clave') + '\n');
}

/** La clave anterior deja de servir. Las fotos que ya están siguen andando. */
function cambiarClave() {
  PropertiesService.getScriptProperties().setProperty('clave', azar_());
  Logger.log('La CLAVE nueva es:\n\n' + PropertiesService.getScriptProperties().getProperty('clave') + '\n');
}

const RAIZ = 'La Piedra Autista';
const PESO_MAXIMO = 2500000;   // letras en base64

function doPost(e) {
  try {
    let pedido;
    try { pedido = JSON.parse(e.postData.contents) || {}; } catch (err) { return contestar_({ error: 'pedido' }); }
    const clave = PropertiesService.getScriptProperties().getProperty('clave');
    if (!clave || typeof pedido.clave !== 'string' || pedido.clave !== clave) return contestar_({ error: 'clave' });
    if (!/^[0-9a-f-]{36}$/.test(pedido.foto)) return contestar_({ error: 'pedido' });
    if (pedido.accion === 'guardar') return contestar_(guardar_(pedido));
    if (pedido.accion === 'leer') return contestar_(leer_(pedido));
    if (pedido.accion === 'borrar') return contestar_(borrar_(pedido));
    return contestar_({ error: 'pedido' });
  } catch (err) {
    console.error(String(err));
    return contestar_({ error: /quota|storage|almacenamiento|espacio/i.test(String(err)) ? 'lleno' : 'otro' });
  }
}

/** Para comprobar en el navegador que quedó publicado. */
function doGet() { return contestar_({ mensaje: 'La Piedra Autista: el script está funcionando.' }); }

function contestar_(x) { return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON); }
function azar_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

/** Guarda una foto. Si ya la había guardado, devuelve la misma. */
function guardar_(x) {
  if (typeof x.datos !== 'string' || x.datos.indexOf('/9j/') !== 0 || x.datos.length > PESO_MAXIMO) return { error: 'pedido' };
  const carpeta = carpeta_(String(x.juntada), limpio_(x.carpeta, 'Juntada'));
  if (!carpeta) return { error: 'ocupado' };
  const nombre = limpio_(x.nombre, x.foto + '.jpg');
  // Drive tarda un poco en encontrar por nombre lo recién creado: por eso también se anota
  const memoria = CacheService.getScriptCache(), anotado = memoria.get('foto:' + x.foto);
  let archivo = anotado ? archivo_(anotado) : null;
  if (!archivo) { const hay = carpeta.getFilesByName(nombre); if (hay.hasNext()) archivo = hay.next(); }
  if (!archivo || archivo.isTrashed()) archivo = carpeta.createFile(Utilities.newBlob(Utilities.base64Decode(x.datos), 'image/jpeg', nombre));
  memoria.put('foto:' + x.foto, archivo.getId(), 21600);
  archivo.setDescription(marca_(x.foto, archivo.getId()));
  return { ok: true, archivo: archivo.getId() };
}

function leer_(x) {
  const archivo = mio_(x);
  if (!archivo || archivo.isTrashed()) return { error: 'no_esta' };
  return { ok: true, datos: Utilities.base64Encode(archivo.getBlob().getBytes()) };
}

/** Va a la papelera de Drive: ahí se puede recuperar durante 30 días. */
function borrar_(x) {
  const archivo = archivo_(x.archivo);
  if (!archivo || archivo.isTrashed()) return { ok: true };   // ya no estaba
  if (!mio_(x)) return { error: 'no_esta' };
  archivo.setTrashed(true);
  return { ok: true };
}

/** Un archivo que no está devuelve null, pero si Google falló hay que avisar: no es lo mismo que «ya no está». */
function archivo_(id) { try { return DriveApp.getFileById(String(id)); } catch (err) { falloGoogle_(err); return null; } }
function falloGoogle_(err) { if (/service (error|invoked)|server error|try again|error de servicio|error del servi|int[eé]ntalo|limit exceeded/i.test(String(err))) throw err; }

/** Solo toca los archivos que guardó este script: llevan en la descripción una marca que nadie más puede armar. */
function mio_(x) {
  const archivo = archivo_(x.archivo);
  return archivo && archivo.getDescription() === marca_(x.foto, archivo.getId()) ? archivo : null;
}
function marca_(foto, archivo) {
  const firma = Utilities.computeHmacSha256Signature(foto + ':' + archivo, PropertiesService.getScriptProperties().getProperty('marca'));
  return 'Foto de La Piedra Autista. No cambiar este texto: ' + Utilities.base64EncodeWebSafe(firma);
}

/** La carpeta de una juntada. Se recuerda por la juntada, no por el nombre: si le cambian el título, cambia el nombre de la carpeta y no se crea otra. */
function carpeta_(juntada, nombre) {
  const traba = LockService.getScriptLock();
  if (!traba.tryLock(25000)) return null;   // dos primeras fotos a la vez: que no creen dos carpetas
  try {
    const p = PropertiesService.getScriptProperties(), clave = 'juntada:' + juntada;
    const vieja = JSON.parse(p.getProperty(clave) || 'null');
    let carpeta = vieja ? viva_(vieja.id) : null;
    if (carpeta) {
      // Si le cambiaste el nombre a mano en Drive, se respeta
      if (vieja.nombre !== nombre && carpeta.getName() === vieja.nombre) { carpeta.setName(nombre); p.setProperty(clave, JSON.stringify({ id: vieja.id, nombre: nombre })); }
      return carpeta;
    }
    let raiz = viva_(p.getProperty('raiz'));
    if (!raiz) { raiz = DriveApp.createFolder(RAIZ); p.setProperty('raiz', raiz.getId()); }
    carpeta = raiz.createFolder(nombre);
    p.setProperty(clave, JSON.stringify({ id: carpeta.getId(), nombre: nombre }));
    return carpeta;
  } finally { traba.releaseLock(); }
}
function viva_(id) {
  if (!id) return null;
  try { const c = DriveApp.getFolderById(id); return c.isTrashed() ? null : c; } catch (err) { falloGoogle_(err); return null; }
}
function limpio_(texto, siNo) { return String(texto || '').replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || siNo; }
