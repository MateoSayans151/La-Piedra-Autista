-- La Piedra Autista, versión 3.3: avisos con la app cerrada para la versión web (iPhone con la app en la pantalla de inicio, y navegadores).
-- Correr DESPUÉS de 4-web.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos: no cambia las claves ni borra dispositivos.
-- Necesita la función Edge «piedra-push» (supabase/functions/piedra-push), publicada con ese nombre y con «Verify JWT» APAGADO.
--
-- Cómo anda: al anotarse un aviso, la base lo pone en la cola de cada dispositivo suscripto y le toca el timbre a la función,
-- que lo cifra y lo manda. Las claves las genera la función sola, la primera vez. Android sigue igual: no usa nada de esto.

-- Control: con 6-mundos.sql ya instalado, este archivo volvería atrás funciones que ahora separan los mundos.
do $$ begin
  if to_regclass('public.krabor_mundos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (6-mundos.sql). No se cambió nada. Si querías cambiar la dirección de la función, corré:  update public.piedra_push_config set direccion = ''https://…'' where id = 1;';
  end if;
end $$;

create extension if not exists pg_net with schema extensions;   -- con esto la base puede llamar a la función

create table if not exists public.piedra_push_config (   -- una sola fila. Nadie la puede leer desde la app: tiene los secretos
  id int primary key default 1 check (id = 1),
  direccion text not null,
  secreto text not null,               -- lo manda la base en cada llamada: sin él, la función no hace nada
  publica text,                        -- par de claves VAPID (RFC 8292). A la app solo va la pública
  privada text,
  llamado timestamptz                  -- última vez que se llamó sin que hubiera un aviso nuevo
);
create table if not exists public.piedra_push_suscripciones (   -- un dispositivo que quiere avisos. Se borra solo al salir o si lo sacan
  id uuid primary key default gen_random_uuid(),
  uid uuid not null unique references public.piedra_sesiones(uid) on delete cascade,
  endpoint text not null unique,       -- la dirección que le dio su navegador
  p256dh text not null,                -- con estas dos se cifra: solo ese dispositivo puede leer el aviso
  auth text not null,
  visto timestamptz not null default now()
);
create table if not exists public.piedra_push_envios (   -- la cola: lo que falta mandar
  id bigint generated always as identity primary key,
  aviso bigint not null references public.piedra_avisos(id) on delete cascade,
  suscripcion uuid not null references public.piedra_push_suscripciones(id) on delete cascade,
  intentos int not null default 0,
  proximo timestamptz not null default now(),   -- no tocarlo antes de esta hora
  unique (aviso, suscripcion)
);
create index if not exists piedra_push_envios_suscripcion on public.piedra_push_envios (suscripcion);

do $$ declare t text; begin
  foreach t in array array['config', 'suscripciones', 'envios'] loop
    execute format('alter table public.piedra_push_%s enable row level security', t);
    execute format('revoke all on public.piedra_push_%s from anon, authenticated', t);
  end loop;
end $$;

-- ┌─────────────────────────────────────────────────────────────────────────────────────────────┐
-- │ LA DIRECCIÓN DE LA FUNCIÓN. Es el único lugar donde se escribe: si cambia, corregirla acá y │
-- │ en la base: update public.piedra_push_config set direccion = 'https://…' where id = 1;       │
-- └─────────────────────────────────────────────────────────────────────────────────────────────┘
insert into public.piedra_push_config (id, direccion, secreto)
  values (1, 'https://wncxcrzgjcevxtqcijev.supabase.co/functions/v1/piedra-push', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (id) do update set direccion = excluded.direccion;

-- ---------- El timbre ----------
-- Las funciones «piedra_al_…» son internas: la app no las puede llamar.

/* Llama a la función. No espera la respuesta (pg_net la hace después de guardar) y, si falla, no molesta a nadie. */
create or replace function public.piedra_al_llamar_push() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config;
begin
  select * into c from piedra_push_config where id = 1;
  perform net.http_post(url := c.direccion, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-piedra-secreto', c.secreto), timeout_milliseconds := 10000);
exception when others then raise warning 'No se pudo llamar a piedra-push: %', sqlerrm;
end $$;

/* Pone los avisos recién anotados en la cola de cada dispositivo. Un problema acá NUNCA impide guardar la juntada. */
create or replace function public.piedra_al_encolar_push() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into piedra_push_envios (aviso, suscripcion)
    select n.id, p.id from nuevos n join piedra_sesiones s on s.integrante = n.para join piedra_push_suscripciones p on p.uid = s.uid;
  if found then perform piedra_al_llamar_push(); end if;   -- si nadie tiene los avisos activados, no se llama
  return null;
exception when others then
  raise warning 'No se pudieron encolar los avisos web: %', sqlerrm;
  return null;
end $$;

create or replace trigger piedra_empujar after insert on public.piedra_avisos
  referencing new table as nuevos for each statement execute function public.piedra_al_encolar_push();

-- ---------- Lo que usa la app ----------

/* Con qué clave suscribirse. `llave` null = todavía no está lista: la pide y la app vuelve a mirar después. */
create or replace function public.piedra_push_estado() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  -- De paso, si quedó algo sin mandar, insiste. Una vez por minuto como mucho entre todos.
  update piedra_push_config set llamado = now() where id = 1 and coalesce(llamado, '-infinity') < now() - interval '1 minute'
    and (publica is null or exists (select 1 from piedra_push_envios where proximo < now() - interval '15 seconds'));
  if found then perform piedra_al_llamar_push(); end if;
  return (select jsonb_build_object('llave', publica) from piedra_push_config where id = 1);
end $$;

/* Guarda este dispositivo. Se puede llamar todas las veces que haga falta. */
create or replace function public.piedra_push_guardar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  -- Solo los servicios de avisos de Apple, Google, Mozilla y Microsoft: así nadie usa la función para llamar a otra dirección
  if coalesce(length(p_endpoint), 0) not between 20 and 1000
    or p_endpoint !~ '^https://(([a-z0-9-]+\.)+push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[A-Za-z0-9/_.~:%?&=+-]+$'
    or coalesce(p_p256dh, '') !~ '^B[A-Za-z0-9_-]{86}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Este navegador no se puede suscribir a los avisos.';
  end if;
  perform 1 from piedra_integrantes where id = yo.id for update;   -- de a uno por persona, para que el tope valga
  delete from piedra_push_suscripciones where (uid = auth.uid()) <> (endpoint = p_endpoint);   -- la anterior de este dispositivo
  insert into piedra_push_suscripciones (uid, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (uid) do update set p256dh = excluded.p256dh, auth = excluded.auth, visto = now();
  -- Hasta 5 dispositivos por persona: se va el que hace más que no abre la app
  delete from piedra_push_suscripciones where id in (select p.id from piedra_push_suscripciones p join piedra_sesiones s on s.uid = p.uid
    where s.integrante = yo.id order by p.uid = auth.uid() desc, p.visto desc offset 5);
end $$;

create or replace function public.piedra_push_borrar() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  delete from piedra_push_suscripciones where uid = auth.uid();
end $$;

/* Un aviso para uno mismo, para comprobar que llegan */
create or replace function public.piedra_push_probar() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v_titulo text := 'Aviso de prueba';
begin
  perform 1 from piedra_integrantes where id = yo.id for update;
  if exists (select 1 from piedra_avisos where para = yo.id and titulo = v_titulo and creado > now() - interval '30 seconds') then
    raise exception 'Ya te mandamos uno. Esperá un ratito.';
  end if;
  insert into piedra_avisos (para, titulo, texto, donde, ref) values (yo.id, v_titulo, 'Si ves esto, los avisos andan.', 'mensaje', gen_random_uuid());
end $$;

-- ---------- Lo que usa la función piedra-push ----------
-- Solo con la llave de servicio, que Supabase le da a la función y nunca sale de ahí.

/* Comprueba el secreto y entrega lo que hay que mandar. Cada envío queda tomado 150 segundos: dos llamadas a la vez no mandan lo mismo. */
create or replace function public.piedra_al_reclamar_push(p_secreto text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config; v jsonb;
begin
  select * into c from piedra_push_config where id = 1;
  if p_secreto is null or p_secreto is distinct from c.secreto then raise exception 'El secreto no coincide.' using hint = 'secreto'; end if;
  -- Se descarta lo viejo y lo que esa persona ya no tiene que ver: cambió quién usa el dispositivo o dejó D&D
  delete from piedra_push_envios e using piedra_avisos a, piedra_push_suscripciones p, piedra_sesiones s, piedra_integrantes i
    where a.id = e.aviso and p.id = e.suscripcion and s.uid = p.uid and i.id = s.integrante
      and (a.creado < now() - interval '12 hours' or a.para <> i.id or (a.donde = 'dnd' and i.miembro is null));
  with libres as (select id from piedra_push_envios where proximo <= now() order by id limit 100 for update skip locked),
    tomados as (update piedra_push_envios e set intentos = e.intentos + 1, proximo = now() + interval '150 seconds' from libres where e.id = libres.id
      returning e.id, e.aviso, e.suscripcion)
  select jsonb_agg(jsonb_build_object('id', t.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
      'aviso', jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'fecha', a.fecha, 'donde', a.donde, 'ref', a.ref)) order by t.id)
    into v from tomados t join piedra_avisos a on a.id = t.aviso join piedra_push_suscripciones p on p.id = t.suscripcion;
  return jsonb_build_object('envios', coalesce(v, '[]'), 'publica', c.publica, 'privada', c.privada);
end $$;

/* Guarda el par de claves solo si no había. Devuelve el que quedó: si dos lo generan a la vez, los dos usan el mismo. */
create or replace function public.piedra_al_guardar_llaves(p_publica text, p_privada text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  update piedra_push_config set publica = p_publica, privada = p_privada where id = 1 and publica is null;
  return (select jsonb_build_object('publica', publica, 'privada', privada) from piedra_push_config where id = 1);
end $$;

/*
 * Anota cómo salió cada envío: [{ id, como, espera }]. `como`: ok | baja (ese dispositivo ya no existe) | despues (reintentar) | no (no insistir).
 * Devuelve en cuántos segundos hay algo más para mandar (null = nada).
 */
create or replace function public.piedra_al_terminar_push(p_resultados jsonb, p_error text) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  delete from piedra_push_suscripciones where id in (select e.suscripcion from jsonb_to_recordset(p_resultados) r(id bigint, como text)
    join piedra_push_envios e on e.id = r.id where r.como = 'baja');
  delete from piedra_push_envios e using jsonb_to_recordset(p_resultados) r(id bigint, como text)
    where e.id = r.id and (r.como in ('ok', 'no') or e.intentos >= 4);
  update piedra_push_envios e set proximo = now() + make_interval(secs => least(greatest(coalesce(r.espera, 0), 5 * 4 ^ (e.intentos - 1)), 3600))
    from jsonb_to_recordset(p_resultados) r(id bigint, como text, espera int) where e.id = r.id and r.como = 'despues';
  if p_error is not null then   -- queda en el registro de errores de la app, sin nombres ni direcciones
    insert into piedra_errores as x (uid, origen, mensaje, version) values ('00000000-0000-0000-0000-000000000000', 'avisos web', left(p_error, 300), 'piedra-push')
      on conflict (uid, origen, mensaje, version) do update set veces = least(x.veces, 999998) + 1, ultimo = clock_timestamp();
  end if;
  return (select greatest(ceil(extract(epoch from min(proximo) - now())), 0)::int from piedra_push_envios);
end $$;

-- ---------- Para revisar si quedó andando ----------
-- En el SQL Editor:   select * from public.piedra_al_revisar_push();

create or replace function public.piedra_al_revisar_push() returns table (que text, como_esta text)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config; r record;
begin
  select * into c from piedra_push_config where id = 1;
  select status_code, error_msg, timed_out, created into r from net._http_response order by created desc, id desc limit 1;
  return query select 'Claves'::text, case when c.publica is null then 'Todavía no: se generan solas cuando la función contesta.' else 'Listas.' end;
  return query select 'Última respuesta de la función'::text, case
    when r.created is null then 'Ninguna en las últimas horas. Esperá unos segundos y volvé a revisar.'
    when r.status_code between 200 and 299 then 'Bien.'
    when r.status_code = 404 then 'No existe: la función tiene que llamarse piedra-push.'
    when r.status_code = 401 then 'Rechazada antes de entrar: hay que apagar «Verify JWT» en la función.'
    when r.status_code = 403 then 'El secreto no coincide: esperá un minuto y revisá de nuevo.'
    else 'Falló (' || coalesce(r.status_code::text, case when r.timed_out then 'tardó demasiado' end, r.error_msg, 'sin respuesta') || '). Mirá Edge Functions → piedra-push → Logs.' end
    || coalesce(' Fue hace ' || round(extract(epoch from now() - r.created) / 60) || ' min.', '');
  return query select 'Dispositivos con avisos'::text, (select count(*) from piedra_push_suscripciones)::text;
  return query select 'Avisos sin mandar'::text, (select count(*) from piedra_push_envios)::text;
  if c.publica is null then perform piedra_al_llamar_push(); end if;   -- de paso, vuelve a probar
end $$;

-- ---------- Permisos ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('piedra_push_estado', 'piedra_push_guardar', 'piedra_push_borrar', 'piedra_push_probar', 'piedra_al_llamar_push', 'piedra_al_encolar_push',
      'piedra_al_reclamar_push', 'piedra_al_guardar_llaves', 'piedra_al_terminar_push', 'piedra_al_revisar_push') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname like 'piedra\_push\_%' then execute format('grant execute on function %s to authenticated', f.firma); end if;
    if f.proname in ('piedra_al_reclamar_push', 'piedra_al_guardar_llaves', 'piedra_al_terminar_push') then
      execute format('grant execute on function %s to service_role', f.firma);
    end if;
  end loop;
end $$;
notify pgrst, 'reload schema';

select public.piedra_al_llamar_push();   -- si la función ya está publicada, genera las claves ahora
select 'Listo. Esperá medio minuto y corré:  select * from public.piedra_al_revisar_push();' as resultado;
