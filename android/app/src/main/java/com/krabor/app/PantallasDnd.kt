package com.krabor.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId

private val margen = PaddingValues(16.dp, 8.dp, 16.dp, 96.dp)
private val aire = Arrangement.spacedBy(10.dp)

/* ---------- Reuniones ---------- */

/* Pantallas de Dungeons & Dragons. */


@Composable
fun Reuniones() {
    val c = cargar("krabor_reuniones_lista")
    Box(Modifier.fillMaxSize()) {
        Segun(c, if (Estado.esDm) "No hay reuniones. Tocá «Proponer» y a todos les llega el aviso." else "Todavía no hay reuniones propuestas.") { v ->
            val (proximas, pasadas) = (v as JSONArray).objetos().partition { momento(it).isAfter(OffsetDateTime.now().minusHours(6)) }
            LazyColumn(contentPadding = margen, verticalArrangement = aire) {
                items(proximas, { it.texto("id") }) { Reunion(it, false) }
                if (pasadas.isNotEmpty()) item { Subtitulo("Anteriores") }
                items(pasadas.reversed(), { it.texto("id") }) { Reunion(it, true) }
            }
        }
        if (Estado.esDm) BotonFlotante("Proponer") { Estado.ir(Pantalla.EditarReunion(null)) }
    }
}

@Composable
private fun Reunion(r: JSONObject, pasada: Boolean) {
    var confirmar by remember { mutableStateOf(false) }
    val cancelada = r.optBoolean("cancelada")
    Tarjeta {
        Text(r.texto("titulo"), style = MaterialTheme.typography.titleLarge)
        Text(fechaLinda(r.texto("fecha")), color = if (pasada || cancelada) Gris else Ambar)
        if (r.texto("lugar").isNotBlank()) Text(r.texto("lugar"), color = Gris)
        if (r.texto("notas").isNotBlank()) Text(r.texto("notas"))
        if (cancelada) Text("Cancelada", color = Sangre)
        else if (!pasada) Asistencia(r.texto("mi_respuesta")) { valor ->
            Nube.rpc("krabor_asistir", "p_reunion" to r.texto("id"), "p_respuesta" to valor)
            Estado.version++
        }
        if (!cancelada) Respuestas(r.lista("respuestas"))
        if (Estado.esDm && !cancelada && !pasada) Row {
            TextButton({ Estado.ir(Pantalla.EditarReunion(r)) }) { Text("Editar") }
            TextButton({ confirmar = true }) { Text("Cancelar reunión", color = Sangre) }
        }
    }
    if (confirmar) Confirmar("¿Cancelar la reunión?", "A todos les llega el aviso de que se canceló.", "Sí, cancelarla", { confirmar = false }) {
        Nube.rpc("krabor_reunion_cancelar", "p_id" to r.texto("id")); Estado.version++; Estado.avisar("Reunión cancelada. A los demás les llega el aviso.")
    }
}

@Composable
fun EditarReunion(r: JSONObject?) {
    var titulo by remember { mutableStateOf(r?.texto("titulo") ?: "") }
    var lugar by remember { mutableStateOf(r?.texto("lugar") ?: "") }
    var notas by remember { mutableStateOf(r?.texto("notas") ?: "") }
    var fecha by remember { mutableStateOf(r?.let { momento(it).atZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime() }
        ?: LocalDateTime.now().plusDays(7).withHour(20).withMinute(0).withSecond(0).withNano(0)) }
    var ocupado by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        OutlinedTextField(titulo, { titulo = it }, Modifier.fillMaxWidth(), label = { Text("Título") }, singleLine = true, keyboardOptions = frases)
        FechaYHora(fecha) { fecha = it }
        OutlinedTextField(lugar, { lugar = it }, Modifier.fillMaxWidth(), label = { Text("Lugar (opcional)") }, singleLine = true, keyboardOptions = frases)
        OutlinedTextField(notas, { notas = it }, Modifier.fillMaxWidth(), label = { Text("Notas (opcional)") }, minLines = 3, keyboardOptions = frases)
        if (r != null) Chico("Si cambiás la fecha, se vuelve a preguntar a todos si pueden.")
        Boton({
            ocupado = true
            Estado.hacer({ ocupado = false }) {
                Nube.rpc("krabor_reunion_guardar", "p_id" to r?.texto("id"), "p_titulo" to titulo,
                    "p_fecha" to fecha.atZone(ZoneId.systemDefault()).toOffsetDateTime().toString(), "p_lugar" to lugar, "p_notas" to notas)
                Estado.volver(); Estado.version++
                Estado.avisar(if (r == null) "Reunión propuesta. A los demás les llega el aviso." else "Reunión actualizada.")
            }
        }, Modifier.fillMaxWidth().height(52.dp), enabled = titulo.isNotBlank() && !ocupado) { Text(if (r == null) "Proponer y avisar a todos" else "Guardar") }
    }
}

/* ---------- Fichas ---------- */

private fun signo(n: Int) = if (n >= 0) "+$n" else "$n"

@Composable
fun Fichas() {
    Segun(cargar("krabor_fichas_lista"), if (Estado.esDm) "Todavía no hay personajes de jugadores en Foundry." else "Todavía no tenés un personaje. Crealo en Foundry y aparece acá.") { v ->
        val fichas = (v as JSONArray).objetos()
        if (!Estado.esDm && fichas.size == 1) CuerpoFicha(fichas[0])
        else LazyColumn(contentPadding = margen, verticalArrangement = aire) {
            items(fichas, { it.texto("id") }) { f ->
                val d = f.getJSONObject("datos")
                Tarjeta(alTocar = { Estado.ir(Pantalla.Ficha(f.texto("id"))) }) {
                    Text(f.texto("nombre"), style = MaterialTheme.typography.titleLarge)
                    Chico(listOf(d.texto("especie"), d.texto("clase")).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { "Sin clase todavía" })
                    Vida(d)
                    val quien = f.optJSONArray("jugadores")?.let { j -> List(j.length()) { j.getString(it) } }.orEmpty()
                    if (Estado.esDm) Chico(if (quien.isEmpty()) "Sin jugador asignado" else "Juega: ${quien.joinToString()}", Hielo)
                }
            }
        }
    }
}

@Composable
fun VerFicha(id: String) = Segun(cargar("krabor_fichas_lista"), "Esa ficha ya no existe.") { v ->
    (v as JSONArray).objetos().firstOrNull { it.texto("id") == id }?.let { CuerpoFicha(it) } ?: Vacio("Esa ficha ya no existe.")
}

@Composable
private fun Vida(d: JSONObject) {
    val max = d.optInt("pg_max"); val pg = d.optInt("pg"); val temp = d.optInt("pg_temp")
    val parte = if (max > 0) (pg.toFloat() / max).coerceIn(0f, 1f) else 0f
    val color = if (parte > .5f) Musgo else if (parte > .25f) Ambar else Sangre
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f).height(8.dp).clip(RoundedCornerShape(4.dp)).background(PanelAlto)) { Box(Modifier.fillMaxWidth(parte).fillMaxHeight().background(color)) }
        Text("$pg/$max PG" + if (temp > 0) " (+$temp)" else "", style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun Dato(nombre: String, valor: String, modifier: Modifier) = Column(modifier.clip(RoundedCornerShape(12.dp)).background(Panel).padding(6.dp, 10.dp),
    horizontalAlignment = Alignment.CenterHorizontally) {
    Text(valor, style = MaterialTheme.typography.titleLarge, maxLines = 1)
    Chico(nombre)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun CuerpoFicha(f: JSONObject) {
    val d = f.getJSONObject("datos")
    LazyColumn(contentPadding = margen, verticalArrangement = aire) {
        item {
            Text(f.texto("nombre"), style = MaterialTheme.typography.headlineMedium)
            Text(listOf(d.texto("especie"), d.texto("clase"), d.texto("trasfondo")).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { "Personaje sin terminar" }, color = Gris)
        }
        item { Tarjeta { Vida(d); d.optJSONArray("estados")?.takeIf { it.length() > 0 }?.let { e -> Text(List(e.length()) { e.getString(it) }.joinToString(), color = Sangre) } } }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Dato("Armadura", d.texto("ca").ifBlank { "–" }, Modifier.weight(1f))
                Dato("Iniciativa", if (d.isNull("iniciativa")) "–" else signo(d.optInt("iniciativa")), Modifier.weight(1f))
                Dato("Compet.", if (d.isNull("competencia")) "–" else signo(d.optInt("competencia")), Modifier.weight(1f))
                Dato("Percep.", d.texto("percepcion").ifBlank { "–" }, Modifier.weight(1f))
            }
            if (d.texto("velocidad").isNotBlank()) Chico("Velocidad: ${d.texto("velocidad")}", modifier = Modifier.padding(top = 8.dp))
        }
        item {
            Subtitulo("Características")
            d.lista("caracteristicas").chunked(3).forEach { fila ->
                Row(Modifier.padding(bottom = 8.dp), Arrangement.spacedBy(8.dp)) {
                    fila.forEach { c ->
                        Column(Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).background(Panel).padding(6.dp, 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Chico(c.texto("nombre"))
                            Text(signo(c.optInt("mod")), style = MaterialTheme.typography.headlineSmall, color = Ambar)
                            Chico("${c.optInt("valor")} · salv. ${signo(c.optInt("salvacion"))}")
                        }
                    }
                    repeat(3 - fila.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
        if (d.lista("habilidades").isNotEmpty()) item {
            Desplegable("Habilidades") {
                d.lista("habilidades").forEach { h ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Text(h.texto("nombre"), Modifier.weight(1f), color = if (h.optBoolean("competente")) Ambar else Hueso)
                        Text(signo(h.optInt("total")))
                    }
                }
                Chico("En ámbar, las que tienen competencia.")
            }
        }
        if (d.lista("espacios").isNotEmpty()) item {
            Subtitulo("Espacios de conjuro")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                d.lista("espacios").forEach { Text("${it.texto("nombre")}: ${it.optInt("valor")}/${it.optInt("max")}", Modifier.clip(RoundedCornerShape(8.dp)).background(Panel).padding(10.dp, 6.dp)) }
            }
        }
        seccion("Conjuros", d.lista("conjuros"))
        seccion("Objetos", d.lista("objetos"))
        d.optJSONObject("monedas")?.takeIf { it.length() > 0 }?.let { m ->
            val n = mapOf("pp" to "platino", "gp" to "oro", "ep" to "electro", "sp" to "plata", "cp" to "cobre")
            item { Text(n.keys.filter { m.has(it) }.joinToString(" · ") { "${m.optInt(it)} ${n[it]}" }, color = Ambar) }
        }
        seccion("Rasgos y dotes", d.lista("rasgos"))
        if (d.texto("historia").isNotBlank()) item { Subtitulo("Historia"); TextoRico(d.texto("historia")) }
        item { Chico("Subida desde Foundry: ${fechaLinda(f.texto("actualizado"))}") }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.seccion(titulo: String, cosas: List<JSONObject>) {
    if (cosas.isEmpty()) return
    item { Subtitulo(titulo) }
    items(cosas.size) { i ->
        val x = cosas[i]
        val extra = buildList {
            if (x.texto("tipo") == "spell") add(if (x.optInt("nivel") == 0) "truco" else "nivel ${x.optInt("nivel")}")
            if (x.optBoolean("preparado")) add("preparado")
            if (x.optInt("cantidad", 1) != 1) add("x${x.optInt("cantidad")}")
            if (x.optBoolean("equipado")) add("equipado")
            if (x.texto("usos").isNotBlank()) add("usos ${x.texto("usos")}")
        }.joinToString(" · ")
        Desplegable(x.texto("nombre"), extra) { if (x.texto("texto").isBlank()) Chico("Sin descripción.") else TextoRico(x.texto("texto")) }
    }
}

@Composable
private fun Desplegable(titulo: String, extra: String = "", contenido: @Composable () -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel)) {
        Row(Modifier.fillMaxWidth().clickable { abierto = !abierto }.padding(16.dp, 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) { Text(titulo); if (extra.isNotBlank()) Chico(extra) }
            Text(if (abierto) "−" else "+", color = Ambar, style = MaterialTheme.typography.titleLarge)
        }
        if (abierto) Column(Modifier.padding(16.dp, 0.dp, 16.dp, 14.dp)) { contenido() }
    }
}

/* ---------- Wiki ---------- */

private val secciones = listOf("partidas" to "Partidas", "mundo" to "Mundo", "diarios" to "Diarios", "reglas" to "Reglas")

@Composable
fun Wiki() {
    var consulta by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize()) {
        OutlinedTextField(consulta, { consulta = it }, Modifier.fillMaxWidth().padding(16.dp, 4.dp), placeholder = { Text("Buscar en la wiki y las reglas") }, singleLine = true,
            leadingIcon = { Icon(Icons.Default.Search, null) }, shape = RoundedCornerShape(14.dp), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            trailingIcon = { if (consulta.isNotEmpty()) IconButton({ consulta = "" }) { Icon(Icons.Default.Close, "Borrar") } })
        if (consulta.trim().length >= 2) Resultados(consulta.trim())
        else {
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(16.dp, 4.dp), Arrangement.spacedBy(8.dp)) {
                secciones.forEach { (k, n) -> FilterChip(Estado.seccionWiki == k, { Estado.seccionWiki = k }, { Text(n) }) }
            }
            key(Estado.seccionWiki) { Seccion(Estado.seccionWiki) }
        }
    }
}

@Composable
private fun Seccion(seccion: String) = Segun(cargar("krabor_wiki_lista", "p_seccion" to seccion), "Todavía no hay nada para mostrar acá.") { v ->
    val grupos = remember(v) { (v as JSONArray).objetos().groupBy { it.texto("grupo") } }
    LazyColumn(contentPadding = margen, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (seccion == "reglas" || seccion == "diarios") items(grupos.keys.toList()) { g ->
            val e = grupos.getValue(g)
            if (e.size == 1) Fila(g, "", e[0].optBoolean("secreto")) { Estado.ir(Pantalla.Entrada(e[0].texto("id"), g)) }
            else Fila(g, "${e.size} páginas", e.all { it.optBoolean("secreto") }) { Estado.ir(Pantalla.Grupo(seccion, g)) }
        } else grupos.forEach { (g, e) ->
            item { Subtitulo(g) }
            items(e, { it.texto("id") }) { FilaEntrada(it) }
        }
    }
}

@Composable
fun VerGrupo(seccion: String, grupo: String) = Segun(cargar("krabor_wiki_lista", "p_seccion" to seccion), "Vacío.") { v ->
    val e = remember(v) { (v as JSONArray).objetos().filter { it.texto("grupo") == grupo } }
    LazyColumn(contentPadding = margen, verticalArrangement = Arrangement.spacedBy(6.dp)) { items(e, { it.texto("id") }) { FilaEntrada(it) } }
}

@Composable
private fun FilaEntrada(e: JSONObject, detalle: String = "") = Fila(e.texto("titulo"), detalle, e.optBoolean("secreto")) { Estado.ir(Pantalla.Entrada(e.texto("id"), e.texto("titulo"))) }

@Composable
private fun Fila(titulo: String, detalle: String, secreto: Boolean, alTocar: () -> Unit) =
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(Panel).clickable(onClick = alTocar).padding(16.dp, 13.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) { Text(titulo); if (detalle.isNotBlank()) Text(detalle, color = Gris, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis) }
        if (secreto) Icon(Icons.Default.Lock, "Solo lo ve el DM", Modifier.size(16.dp), tint = Gris)
    }

@Composable
private fun Resultados(q: String) {
    var r by remember { mutableStateOf<List<JSONObject>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(q) {
        delay(350)
        try { r = (Nube.rpc("krabor_wiki_buscar", "p_consulta" to q) as JSONArray).objetos(); error = null }
        catch (e: CancellationException) { throw e } catch (e: Exception) { error = e.message }
    }
    val l = r
    when {
        error != null -> Vacio(error!!)
        l == null -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
        l.isEmpty() -> Vacio("No encontré nada con «$q».")
        else -> LazyColumn(contentPadding = margen, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(l, { it.texto("id") }) { FilaEntrada(it, "${it.texto("grupo")} · ${it.texto("extracto").replace("\n", " ").replace("## ", "")}") }
        }
    }
}

@Composable
fun VerEntrada(id: String) = Segun(cargar("krabor_wiki_leer", "p_id" to id), "Esta página ya no existe.") { v ->
    v as JSONObject
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp, 8.dp, 16.dp, 40.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(v.texto("titulo"), style = MaterialTheme.typography.headlineSmall)
        Chico(v.texto("grupo") + if (v.optBoolean("secreto")) " · solo lo ve el DM" else "")
        if (v.texto("contenido").isBlank()) Chico("Esta página no tiene texto.") else TextoRico(v.texto("contenido"))
    }
}

/* ---------- Oráculo ---------- */

/** Vive fuera de la pantalla: la respuesta llega aunque cambies de pestaña. */
object Charla {
    val mensajes = mutableStateListOf<JSONObject>()
    var pendiente by mutableStateOf<String?>(null)
    var error by mutableStateOf<String?>(null)
    var borrador by mutableStateOf("")
    private var cargada = false
    fun limpiar() { mensajes.clear(); pendiente = null; error = null; borrador = ""; cargada = false }
    suspend fun cargar() {
        if (cargada) return
        val l = (Nube.rpc("krabor_consultas_lista") as JSONArray).objetos()
        if (mensajes.isEmpty()) mensajes.addAll(l)
        cargada = true
    }
    // "quick-action" es el nombre con que quedó creada en Supabase la función krabor-oraculo
    fun preguntar() {
        val p = borrador.trim()
        if (p.isEmpty() || pendiente != null) return
        pendiente = p; borrador = ""; error = null
        enSegundoPlano.launchSeguro({ borrador = p }) { mensajes.add(Nube.funcion("quick-action", "pregunta" to p)) }
    }
    private fun kotlinx.coroutines.CoroutineScope.launchSeguro(siFalla: () -> Unit, que: suspend () -> Unit) =
        Estado.hacer({ pendiente = null }) { try { que() } catch (e: Exception) { siFalla(); error = if (e is SinConexion) "Se cortó la conexión antes de que llegara la respuesta." else e.message ?: "No llegó la respuesta."; if (e is ErrorNube && (e.sinSesion || e.sinDnd)) throw e } }
}

@Composable
fun Oraculo() {
    val lista = rememberLazyListState()
    LaunchedEffect(Estado.version) { try { Charla.cargar() } catch (e: CancellationException) { throw e } catch (_: Exception) {} }
    LaunchedEffect(Charla.mensajes.size, Charla.pendiente, Charla.error) { val n = Charla.mensajes.size * 2 + (if (Charla.pendiente != null) 2 else 0) + if (Charla.error != null) 1 else 0; if (n > 0) lista.scrollToItem(maxOf(0, n - 2)) }
    Column(Modifier.fillMaxSize()) {
        Box(Modifier.weight(1f)) {
            if (Charla.mensajes.isEmpty() && Charla.pendiente == null && Charla.error == null) Vacio("Preguntale lo que quieras sobre la campaña, tu ficha o las reglas.\n\nPor ejemplo: «¿Qué hace Bola de fuego?»")
            LazyColumn(state = lista, contentPadding = PaddingValues(16.dp, 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Charla.mensajes.forEach { m -> item { Pregunta(m.texto("pregunta")) }; item { Respuesta(m) } }
                Charla.pendiente?.let { p -> item { Pregunta(p) }; item { Text("El Oráculo está consultando… Puede tardar hasta un minuto.", color = Gris) } }
                Charla.error?.let { e -> item { Tarjeta { Text("El Oráculo no pudo responder", color = Sangre); Text(e); Chico("Tu pregunta quedó escrita abajo: tocá enviar para probar de nuevo.") } } }
            }
        }
        Row(Modifier.fillMaxWidth().background(Panel).padding(12.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
            TextField(Charla.borrador, { Charla.borrador = it.take(1000) }, Modifier.weight(1f), placeholder = { Text("Tu pregunta") }, maxLines = 4, shape = RoundedCornerShape(14.dp),
                keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Send), keyboardActions = KeyboardActions(onSend = { Charla.preguntar() }),
                colors = TextFieldDefaults.colors(focusedIndicatorColor = Panel, unfocusedIndicatorColor = Panel))
            IconButton({ Charla.preguntar() }, enabled = Charla.borrador.isNotBlank() && Charla.pendiente == null) { Icon(Icons.AutoMirrored.Filled.Send, "Preguntar", tint = if (Charla.borrador.isBlank()) Gris else Ambar) }
        }
    }
}

@Composable
private fun Pregunta(t: String) = Box(Modifier.fillMaxWidth(), Alignment.CenterEnd) {
    Text(t, Modifier.padding(start = 48.dp).clip(RoundedCornerShape(14.dp)).background(PanelAlto).padding(14.dp, 10.dp))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Respuesta(m: JSONObject) = Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    TextoRico(m.texto("respuesta"))
    val f = m.lista("fuentes")
    if (f.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        f.forEach { x -> SuggestionChip({ Estado.ir(Pantalla.Entrada(x.texto("id"), x.texto("titulo"))) }, { Text(x.texto("titulo"), maxLines = 1, overflow = TextOverflow.Ellipsis) }) }
    }
}

/* ---------- Mesa ---------- */

@Composable
fun Mesa() {
    val p = Estado.perfil ?: return
    val c = LocalContext.current
    val miembros = (cargar("krabor_miembros_lista").valor as? JSONArray)?.objetos().orEmpty()
    val grupo = (cargar("piedra_grupo_lista").valor as? JSONArray)?.objetos().orEmpty()
    LazyColumn(contentPadding = margen, verticalArrangement = aire) {
        item {
            Tarjeta {
                Text(p.texto("mundo"), style = MaterialTheme.typography.titleLarge)
                if (p.texto("sincronizado").isNotBlank()) Chico("Últimos datos de Foundry: ${fechaLinda(p.texto("sincronizado"))}")
            }
        }
        item { Subtitulo("Usuarios de Foundry") }
        items(miembros, { it.texto("id") }) { m ->
            val quien = grupo.firstOrNull { it.texto("miembro") == m.texto("id") }
            Tarjeta(alTocar = quien?.let { q -> { Estado.ir(Pantalla.Integrante(q.texto("id"))) } }) {
                Text(m.texto("nombre") + if (m.optBoolean("es_dm")) " (DM)" else "")
                if (quien == null) Chico("Sin asignar a nadie del grupo") else Chico("Es ${quien.texto("nombre")}", Musgo)
                if (!m.optBoolean("es_dm")) TextButton({ Estado.hacer {
                    compartir(c, "Código de ${m.texto("nombre")} para la partida de D&D. En La Piedra Autista tocá D&D y pegalo:", Nube.rpc("krabor_invitar", "p_miembro" to m.texto("id")) as String)
                } }) { Text("Mandar código de D&D") }
            }
        }
        item { Chico("Quien use un código entra como ese usuario. También podés asignarlo sin código: Grupo, tocá su nombre y elegí su usuario de Foundry.") }
    }
}
