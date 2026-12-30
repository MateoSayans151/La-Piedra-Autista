/*
 * Los avisos con la app cerrada, en la versión web. El navegador despierta este archivo cuando llega uno.
 * A propósito no guarda nada ni toca los pedidos de la página: así nadie se queda con una versión vieja de la app.
 * La otra mitad está en src/avisosPush.ts y src/avisos.web.ts.
 */
addEventListener("install", () => skipWaiting());

const ventanas = () => clients.matchAll({ type: "window", includeUncontrolled: true });

/** "Lunes 28 de diciembre, 20:30", en la hora de este dispositivo. */
function fechaLinda(texto) {
  const f = new Date(texto ?? "");
  if (isNaN(f)) return "";
  const parte = o => f.toLocaleDateString("es", o), dos = n => String(n).padStart(2, "0");
  const dia = parte({ weekday: "long" });
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${f.getDate()} de ${parte({ month: "long" })}, ${dos(f.getHours())}:${dos(f.getMinutes())}`;
}

addEventListener("push", e => e.waitUntil(mostrar(e.data)));

async function mostrar(datos) {
  let a = {};
  try { a = datos.json(); } catch { /* vino vacío: se avisa igual, porque iPhone lo exige */ }
  const abiertas = await ventanas();
  // Safari saca el permiso si un aviso no se muestra. Los demás dejan no repetirlo si la app está a la vista: ahí sale un cartelito adentro
  const adentro = /Chrome|Firefox/.test(navigator.userAgent) && abiertas.some(v => v.visibilityState === "visible");
  if (!adentro) {
    await registration.showNotification(a.titulo || "Dragones", {
      body: [fechaLinda(a.fecha), a.titulo ? a.texto : "Hay novedades en tus mundos."].filter(Boolean).join("\n"),
      tag: a.id ? `aviso-${a.id}` : "novedades",   // si el mismo llega dos veces, queda uno solo
      icon: "/iconos/192.png", lang: "es", data: { donde: a.donde, ref: a.ref, mundo: a.mundo }
    });
  }
  for (const v of abiertas) v.postMessage({ tipo: "llego", titulo: adentro ? a.titulo : "" });
}

addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(abrir(e.notification.data ?? {})); });

async function abrir({ donde = "", ref = "", mundo = "" }) {
  const abiertas = await ventanas();
  const una = abiertas.find(v => v.visibilityState === "visible") ?? abiertas[0];
  if (una) {
    try { await una.focus(); una.postMessage({ tipo: "abrir", donde, ref, mundo }); return; } catch { /* se cerró justo: se abre de nuevo */ }
  }
  await clients.openWindow(`/#aviso=${donde}.${ref}${mundo ? `.${mundo}` : ""}`);
}

// El navegador cambió la dirección de este dispositivo. La sesión la tiene la app: si está abierta la guarda ahora, y si no, al abrirse
addEventListener("pushsubscriptionchange", e => e.waitUntil(ventanas().then(todas => todas.forEach(v => v.postMessage({ tipo: "cambio" })))));
