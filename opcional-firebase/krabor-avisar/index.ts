// Manda las notificaciones de juntadas y reuniones por Firebase Cloud Messaging.
// Secreto: FCM_SERVICE_ACCOUNT = el contenido completo del archivo .json de la cuenta de servicio.
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const b64 = (d: Uint8Array | string) => {
  const b = typeof d === "string" ? new TextEncoder().encode(d) : d;
  return btoa(Array.from(b, c => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function permisoGoogle(cuenta: { client_email: string; private_key: string }) {
  const ahora = Math.floor(Date.now() / 1000);
  const base = `${b64(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64(JSON.stringify({
    iss: cuenta.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 }))}`;
  const der = Uint8Array.from(atob(cuenta.private_key.replace(/-----[^-]+-----|\s/g, "")), c => c.charCodeAt(0));
  const llave = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llave, new TextEncoder().encode(base)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${base}.${b64(firma)}` }) });
  if (!r.ok) throw new Error("Firebase rechazó la cuenta de servicio (FCM_SERVICE_ACCOUNT).");
  return (await r.json()).access_token as string;
}

Deno.serve(async (req: Request) => {
  try {
    const { tipo, reunion, juntada } = await req.json();   // reunion = D&D, juntada = grupo
    // La base controla quién puede avisar qué, y arma el texto y la lista de celulares
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${juntada ? "piedra_aviso" : "krabor_aviso"}`, { method: "POST",
      headers: { Authorization: req.headers.get("Authorization") ?? "", apikey: req.headers.get("apikey") ?? "", "Content-Type": "application/json" },
      body: JSON.stringify(juntada ? { p_tipo: tipo, p_juntada: juntada } : { p_tipo: tipo, p_reunion: reunion }) });
    const aviso = await r.json();
    if (!r.ok) throw new Error(aviso?.message ?? `Error ${r.status}`);
    if (!aviso.tokens.length) return json({ enviados: 0, celulares: 0 });

    const secreto = Deno.env.get("FCM_SERVICE_ACCOUNT");
    if (!secreto) throw new Error("Falta el secreto FCM_SERVICE_ACCOUNT en Supabase.");
    const cuenta = JSON.parse(secreto);
    const permiso = await permisoGoogle(cuenta);
    const envios = await Promise.all(aviso.tokens.map((token: string) =>
      fetch(`https://fcm.googleapis.com/v1/projects/${cuenta.project_id}/messages:send`, { method: "POST",
        headers: { Authorization: `Bearer ${permiso}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message: { token, android: { priority: "HIGH" },
          data: { titulo: aviso.titulo, texto: aviso.texto, fecha: aviso.fecha, id: String(juntada ?? reunion), donde: juntada ? "grupo" : "dnd" } } }) }).then(x => x.ok, () => false)));
    return json({ enviados: envios.filter(Boolean).length, celulares: aviso.tokens.length });
  } catch (e) {
    return json({ message: (e as Error).message }, 400);
  }
});
