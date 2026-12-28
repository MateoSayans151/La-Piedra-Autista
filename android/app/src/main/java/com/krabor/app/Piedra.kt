package com.krabor.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId

/* La Piedra Autista: juntadas, grupo, casas y juegos de mesa. */

private val margen = PaddingValues(16.dp, 12.dp, 16.dp, 96.dp)
private val aire = Arrangement.spacedBy(10.dp)
val frases = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences)

@Composable
fun BoxScope.BotonFlotante(texto: String, alTocar: () -> Unit) = ExtendedFloatingActionButton(alTocar, Modifier.align(Alignment.BottomEnd).padding(16.dp),
    containerColor = LocalPaleta.current.fuerte, contentColor = LocalPaleta.current.sobreFuerte) { Icon(Icons.Default.Add, null); Spacer(Modifier.width(8.dp)); Text(texto) }

@Composable
private fun Formulario(contenido: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = contenido)

@Composable
private fun Campo(valor: String, alCambiar: (String) -> Unit, nombre: String, lineas: Int = 1) =
    OutlinedTextField(valor, alCambiar, Modifier.fillMaxWidth(), label = { Text(nombre) }, singleLine = lineas == 1, minLines = lineas, keyboardOptions = frases)

/** Botón de guardar: se apaga mientras guarda, vuelve atrás y actualiza la lista. */
@Composable
private fun Guardar(texto: String, listo: Boolean, que: suspend () -> Unit) {
    var ocupado by remember { mutableStateOf(false) }
    Boton({ ocupado = true; Estado.hacer({ ocupado = false }) { que(); Estado.volver(); Estado.version++ } }, Modifier.fillMaxWidth().height(52.dp), enabled = listo && !ocupado) { Text(texto) }
}

@Composable
private fun Borrar(texto: String, pregunta: String, detalle: String, que: suspend () -> Unit) {
    var preguntar by remember { mutableStateOf(false) }
    TextButton({ preguntar = true }) { Text(texto, color = Sangre) }
    if (preguntar) Confirmar(pregunta, detalle, texto, { preguntar = false }) { que(); Estado.volver(); Estado.version++ }
}

@Composable
fun Confirmar(pregunta: String, detalle: String, si: String, alCerrar: () -> Unit, que: suspend () -> Unit) = AlertDialog(alCerrar, title = { Text(pregunta) }, text = { Text(detalle) },
    confirmButton = { TextButton({ alCerrar(); Estado.hacer { que() } }) { Text(si, color = Sangre) } }, dismissButton = { TextButton(alCerrar) { Text("Volver") } })

fun abrirMapa(c: Context, direccion: String) {
    val q = Uri.encode(direccion)
    runCatching { c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$q"))) }
        .recoverCatching { c.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/search/?api=1&query=$q"))) }
        .onFailure { Estado.avisar("No encontré una app de mapas.") }
}

/* ---------- Juntadas ---------- */

@Composable
fun Juntadas() {
    Box(Modifier.fillMaxSize()) {
        Segun(cargar("piedra_juntadas_lista"), "No hay ninguna juntada en vista. Tocá «Armar juntada» y al grupo le llega el aviso.") { v ->
            val (proximas, pasadas) = (v as JSONArray).objetos().partition { momento(it).isAfter(OffsetDateTime.now().minusHours(8)) }
            LazyColumn(contentPadding = margen, verticalArrangement = aire) {
                item { PermisoAvisos() }
                if (proximas.isEmpty()) item { Text("No hay ninguna juntada en vista.", color = Gris) }
                items(proximas, { it.texto("id") }) { TarjetaJuntada(it, it === proximas.first()) }
                if (pasadas.isNotEmpty()) item { Subtitulo("Anteriores") }
                items(pasadas.reversed(), { it.texto("id") }) { TarjetaJuntada(it, false) }
            }
        }
        BotonFlotante("Armar juntada") { Estado.ir(Pantalla.EditarJuntada(null)) }
    }
}

/** La próxima juntada va destacada en amarillo. */
@Composable
private fun TarjetaJuntada(j: JSONObject, destacada: Boolean) {
    val p = LocalPaleta.current
    val cancelada = j.optBoolean("cancelada")
    val fondo = if (destacada && !cancelada) p.fuerte else p.panel
    val suave = if (destacada && !cancelada) p.sobreFuerte else p.gris
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(fondo).clickable { Estado.ir(Pantalla.Juntada(j.texto("id"))) }.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(j.texto("titulo"), style = MaterialTheme.typography.titleLarge)
        Text(fechaLinda(j.texto("fecha")))
        if (j.texto("lugar").isNotBlank()) Text(j.texto("lugar"), color = suave)
        val van = j.lista("respuestas").count { it.texto("respuesta") == "si" }
        val mia = when (j.texto("mi_respuesta")) { "si" -> "vos vas"; "no" -> "vos no podés"; "quizas" -> "vos quizás"; else -> "falta tu respuesta" }
        if (cancelada) Text("Cancelada", color = p.mal) else Text("Van $van · $mia", color = suave, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
    }
}

@Composable
fun VerJuntada(id: String) = Segun(cargar("piedra_juntadas_lista"), "Esa juntada ya no existe.") { v ->
    (v as JSONArray).objetos().firstOrNull { it.texto("id") == id }?.let { DetalleJuntada(it) } ?: Vacio("Esa juntada ya no existe.")
}

private val tipos = listOf("juego" to "Para jugar", "bebida" to "Para tomar", "comida" to "Para comer", "otro" to "Otras cosas")

@Composable
private fun DetalleJuntada(j: JSONObject) {
    val c = LocalContext.current
    val id = j.texto("id")
    val cancelada = j.optBoolean("cancelada")
    var cancelar by remember { mutableStateOf(false) }
    var agregando by remember { mutableStateOf<String?>(null) }
    LazyColumn(contentPadding = margen, verticalArrangement = aire) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(j.texto("titulo"), style = MaterialTheme.typography.headlineMedium)
                Text(fechaLinda(j.texto("fecha")), color = Ambar, fontWeight = FontWeight.Medium)
                if (cancelada) Text("Cancelada", color = Sangre)
                if (j.texto("organiza").isNotBlank()) Chico("Organiza ${j.texto("organiza")}")
                if (j.texto("notas").isNotBlank()) Text(j.texto("notas"), Modifier.padding(top = 6.dp))
            }
        }
        if (j.texto("lugar").isNotBlank()) item { Lugar(j.texto("lugar"), j.texto("direccion")) { abrirMapa(c, j.texto("direccion").ifBlank { j.texto("lugar") }) } }
        item {
            Tarjeta {
                if (!cancelada) Asistencia(j.texto("mi_respuesta")) { valor ->
                    Nube.rpc("piedra_asistir", "p_juntada" to id, "p_respuesta" to valor)
                    Estado.version++
                }
                Respuestas(j.lista("respuestas"))
            }
        }
        tipos.forEach { (tipo, nombre) ->
            val cosas = j.lista("cosas").filter { it.texto("tipo") == tipo }
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Subtitulo(nombre, Modifier.weight(1f))
                    if (!cancelada) TextButton({ agregando = tipo }) { Text("Agregar") }
                }
                if (cosas.isEmpty()) Chico("Nada anotado todavía.")
            }
            items(cosas, { it.texto("id") }) { Cosa(it, cancelada) }
        }
        if (j.optBoolean("editable") && !cancelada) item {
            Row(Modifier.padding(top = 12.dp)) {
                TextButton({ Estado.ir(Pantalla.EditarJuntada(j)) }) { Text("Editar") }
                TextButton({ cancelar = true }) { Text("Cancelar juntada", color = Sangre) }
            }
        }
    }
    if (cancelar) Confirmar("¿Cancelar la juntada?", "A todos les llega el aviso de que se canceló.", "Sí, cancelarla", { cancelar = false }) {
        Nube.rpc("piedra_juntada_cancelar", "p_id" to id); Estado.version++; Estado.avisar("Juntada cancelada. A los demás les llega el aviso.")
    }
    when (val t = agregando) {
        null -> {}
        "juego" -> ElegirJuego(j) { agregando = null }
        else -> AgregarCosa(id, t) { agregando = null }
    }
}

@Composable
private fun Lugar(nombre: String, direccion: String, alMapa: () -> Unit) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel).clickable(onClick = alMapa).padding(16.dp, 14.dp),
    verticalAlignment = Alignment.CenterVertically) {
    Icon(Icons.Default.LocationOn, null, tint = Ambar)
    Column(Modifier.weight(1f).padding(horizontal = 12.dp)) { Text(nombre, fontWeight = FontWeight.Medium); if (direccion.isNotBlank()) Chico(direccion) }
    Text("Cómo llegar", color = Ambar, style = MaterialTheme.typography.labelLarge)
}

@Composable
private fun Cosa(x: JSONObject, cancelada: Boolean) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel).padding(start = 16.dp, end = 4.dp, top = 6.dp, bottom = 6.dp).heightIn(min = 48.dp),
    verticalAlignment = Alignment.CenterVertically) {
    val id = x.texto("id")
    val mio = x.optBoolean("lo_llevo")
    val lleva = x.texto("lleva")
    Column(Modifier.weight(1f)) {
        Text(x.texto("texto"))
        Chico(if (mio) "Lo llevás vos" else if (lleva.isBlank()) "Falta quien lo lleve" else "Lo lleva $lleva", if (mio) Musgo else if (lleva.isBlank()) Sangre else Gris)
    }
    if (!cancelada && (mio || lleva.isBlank())) TextButton({ Estado.hacer { Nube.rpc("piedra_cosa_llevar", "p_id" to id, "p_lo_llevo" to !mio); Estado.version++ } }) { Text(if (mio) "No lo llevo" else "Lo llevo yo") }
    if (!cancelada && x.optBoolean("borrable")) IconButton({ Estado.hacer { Nube.rpc("piedra_cosa_borrar", "p_id" to id); Estado.version++ } }) { Icon(Icons.Default.Close, "Sacar ${x.texto("texto")}", tint = Gris) }
}

@Composable
private fun LoLlevo(valor: Boolean, alCambiar: (Boolean) -> Unit) = Row(Modifier.fillMaxWidth().clickable { alCambiar(!valor) }, verticalAlignment = Alignment.CenterVertically) { Checkbox(valor, alCambiar); Text("Lo llevo yo") }

@Composable
private fun AgregarCosa(juntada: String, tipo: String, cerrar: () -> Unit) {
    var texto by remember { mutableStateOf("") }
    var mio by remember { mutableStateOf(true) }
    AlertDialog(cerrar, title = { Text(when (tipo) { "bebida" -> "¿Qué se toma?"; "comida" -> "¿Qué se come?"; else -> "¿Qué hace falta?" }) },
        text = { Column(verticalArrangement = aire) { Campo(texto, { texto = it }, when (tipo) { "bebida" -> "Ej.: Coca, fernet, 2 litros"; "comida" -> "Ej.: pizzas, 3 docenas"; else -> "Ej.: hielo, sillas, parlante" }); LoLlevo(mio) { mio = it } } },
        confirmButton = { TextButton({ cerrar(); Estado.hacer { agregar(juntada, tipo, texto, null, mio) } }, enabled = texto.isNotBlank()) { Text("Agregar") } }, dismissButton = { TextButton(cerrar) { Text("Volver") } })
}

private suspend fun agregar(juntada: String, tipo: String, texto: String, juego: String?, mio: Boolean) {
    Nube.rpc("piedra_cosa_agregar", "p_juntada" to juntada, "p_tipo" to tipo, "p_texto" to texto, "p_juego" to juego, "p_lo_llevo" to mio); Estado.version++
}

/** Muestra los juegos del grupo: primero los que sirven para la cantidad de gente que va. */
@Composable
private fun ElegirJuego(j: JSONObject, cerrar: () -> Unit) {
    val juegos = (cargar("piedra_juegos_lista").valor as? JSONArray)?.objetos().orEmpty()
    val van = j.lista("respuestas").filter { it.texto("respuesta") == "si" }.map { it.texto("id") }
    val yaEstan = j.lista("cosas").map { it.texto("juego") }.toSet()
    fun sirve(g: JSONObject) = van.size in (if (g.isNull("minimo")) 1 else g.optInt("minimo"))..(if (g.isNull("maximo")) 99 else g.optInt("maximo"))
    val lista = juegos.filter { it.texto("id") !in yaEstan }.sortedWith(compareByDescending<JSONObject> { sirve(it) }.thenByDescending { it.texto("duenio_id") in van })
    AlertDialog(cerrar, title = { Text("¿Qué se juega?") }, confirmButton = { TextButton(cerrar) { Text("Volver") } }, text = {
        Column(verticalArrangement = aire) {
            Chico("Por ahora van ${van.size}. Los que sirven para esa cantidad aparecen primero.")
            if (lista.isEmpty()) Text("No quedan juegos para agregar. Cargá los tuyos en la pestaña Juegos.")
            LazyColumn(Modifier.heightIn(max = 380.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(lista, { it.texto("id") }) { g ->
                    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(PanelAlto).clickable { cerrar(); Estado.hacer { agregar(j.texto("id"), "juego", g.texto("nombre"), g.texto("id"), g.optBoolean("mio")) } }.padding(14.dp, 10.dp)) {
                        Text(g.texto("nombre"))
                        Chico(listOf(jugadores(g), "de ${g.texto("duenio")}" + if (g.texto("duenio_id") in van) "" else " (todavía no confirmó)", if (sirve(g)) "" else "no da la cantidad").filter { it.isNotBlank() }.joinToString(" · "), if (sirve(g)) Gris else Sangre)
                    }
                }
            }
        }
    })
}

@Composable
fun EditarJuntada(j: JSONObject?) {
    var titulo by remember { mutableStateOf(j?.texto("titulo") ?: "") }
    var fecha by remember { mutableStateOf(j?.let { momento(it).atZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime() } ?: LocalDateTime.now().plusDays(7).withHour(21).withMinute(0).withSecond(0).withNano(0)) }
    var casa by remember { mutableStateOf(j?.texto("casa")?.ifBlank { null }) }
    var lugar by remember { mutableStateOf(if (j != null && j.isNull("casa")) j.texto("lugar") else "") }
    var notas by remember { mutableStateOf(j?.texto("notas") ?: "") }
    val casas = (cargar("piedra_casas_lista").valor as? JSONArray)?.objetos().orEmpty()
    Formulario {
        Campo(titulo, { titulo = it }, "¿Qué se hace? Ej.: Noche de juegos")
        FechaYHora(fecha) { fecha = it }
        Text("¿En qué casa?", fontWeight = FontWeight.Medium)
        Column {
            casas.forEach { x -> Opcion(x.texto("nombre"), x.texto("direccion"), casa == x.texto("id")) { casa = x.texto("id") } }
            Opcion("Otro lugar", "", casa == null) { casa = null }
        }
        if (casa == null) Campo(lugar, { lugar = it }, "Lugar o dirección")
        if (casas.isEmpty()) Chico("Las casas se cargan en la pestaña Grupo, en Casas.")
        Campo(notas, { notas = it }, "Notas (opcional)", 3)
        if (j != null) Chico("Si cambiás la fecha, se vuelve a preguntar a todos si pueden.") else Chico("Después de crearla podés anotar juegos, bebidas y comida.")
        Guardar(if (j == null) "Crear y avisar al grupo" else "Guardar", titulo.isNotBlank()) {
            Nube.rpc("piedra_juntada_guardar", "p_id" to j?.texto("id"), "p_titulo" to titulo, "p_fecha" to fecha.atZone(ZoneId.systemDefault()).toOffsetDateTime().toString(),
                "p_casa" to casa, "p_lugar" to if (casa == null) lugar else "", "p_notas" to notas)
            Estado.avisar(if (j == null) "Juntada creada. A los demás les llega el aviso." else "Juntada actualizada.")
        }
    }
}

@Composable
private fun Opcion(nombre: String, detalle: String, elegida: Boolean, alTocar: () -> Unit) = Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable(onClick = alTocar).padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
    RadioButton(elegida, alTocar); Column { Text(nombre); if (detalle.isNotBlank()) Chico(detalle) }
}

/* ---------- Grupo y casas ---------- */

@Composable
fun GrupoYCasas() {
    var casas by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.padding(16.dp, 8.dp, 16.dp, 0.dp), Arrangement.spacedBy(8.dp)) {
            FilterChip(!casas, { casas = false }, { Text("Integrantes") })
            FilterChip(casas, { casas = true }, { Text("Casas") })
        }
        if (casas) Casas() else Integrantes()
    }
}

@Composable
private fun Inicial(nombre: String) = Box(Modifier.size(44.dp).clip(CircleShape).background(LocalPaleta.current.fuerte), Alignment.Center) {
    Text(nombre.trim().take(1).uppercase(), color = LocalPaleta.current.sobreFuerte, style = MaterialTheme.typography.titleLarge)
}

private fun JSONObject.juegos() = optJSONArray("juegos")?.let { a -> List(a.length()) { a.getString(it) } }.orEmpty()

@Composable
private fun Integrantes() = Box(Modifier.fillMaxSize()) {
    Segun(cargar("piedra_grupo_lista"), "Todavía no hay nadie.") { v ->
        LazyColumn(contentPadding = margen, verticalArrangement = aire) {
            items((v as JSONArray).objetos(), { it.texto("id") }) { i ->
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel).clickable { Estado.ir(Pantalla.Integrante(i.texto("id"))) }.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    Inicial(i.texto("nombre"))
                    Column(Modifier.padding(start = 14.dp)) {
                        Text(i.texto("nombre") + if (i.optBoolean("yo")) " (vos)" else "", style = MaterialTheme.typography.titleMedium)
                        val n = i.juegos().size
                        Chico(if (!i.optBoolean("unido")) "Todavía no se unió" else i.texto("sobre").ifBlank { if (n == 0) "Sin juegos cargados" else if (n == 1) "1 juego" else "$n juegos" })
                    }
                }
            }
        }
    }
}

@Composable
fun VerIntegrante(id: String) = Segun(cargar("piedra_grupo_lista"), "Esa persona ya no está en el grupo.") { v ->
    val i = (v as JSONArray).objetos().firstOrNull { it.texto("id") == id }
    if (i == null) Vacio("Esa persona ya no está en el grupo.") else {
        val c = LocalContext.current
        val nombre = i.texto("nombre")
        LazyColumn(contentPadding = margen, verticalArrangement = aire) {
            item { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) { Inicial(nombre); Text(nombre, style = MaterialTheme.typography.headlineMedium) } }
            if (i.texto("sobre").isNotBlank()) item { Text(i.texto("sobre")) }
            item { Subtitulo("Sus juegos"); if (i.juegos().isEmpty()) Chico("No cargó ninguno todavía.") else i.juegos().forEach { Text(it, Modifier.padding(vertical = 4.dp)) } }
            if (i.optBoolean("yo") || Estado.esAdmin) item { OutlinedButton({ Estado.ir(Pantalla.EditarIntegrante(i)) }) { Text("Editar datos") } }
            if (Estado.esAdmin) item {
                Subtitulo("Cambio de celular")
                Chico("Si cambia de celular o borra la app, mandale un código en privado para que vuelva a entrar como ${nombre}. Sirve una sola vez.")
                OutlinedButton({ Estado.hacer { compartir(c, "Código de $nombre para entrar a La Piedra Autista desde otro celular (tocá «Ya estaba y cambié de celular»):", Nube.rpc("piedra_integrante_invitar", "p_id" to id) as String) } }, Modifier.padding(top = 8.dp)) { Text("Mandar código") }
            }
            if (Estado.esDm && !i.optBoolean("yo")) item { AccesoDnd(i) }
            if (Estado.esAdmin && !i.optBoolean("yo")) item {
                Borrar("Sacar del grupo", "¿Sacar a $nombre del grupo?", "Deja de entrar a la app y se borran los juegos que cargó.") { Nube.rpc("piedra_integrante_quitar", "p_id" to id) }
            }
        }
    }
}

/** El DM elige qué usuario de Foundry es cada persona. */
@Composable
private fun AccesoDnd(i: JSONObject) {
    val miembros = (cargar("krabor_miembros_lista").valor as? JSONArray)?.objetos().orEmpty().filter { !it.optBoolean("es_dm") }
    fun elegir(m: String?) = Estado.hacer { Nube.rpc("piedra_vincular", "p_id" to i.texto("id"), "p_miembro" to m); Estado.version++ }
    Column {
        Subtitulo("Dungeons & Dragons")
        Chico("Elegí qué usuario de Foundry es. Va a ver las fichas y la wiki de ese usuario.")
        Opcion("No juega", "", i.isNull("miembro")) { elegir(null) }
        miembros.forEach { m -> Opcion(m.texto("nombre"), "", i.texto("miembro") == m.texto("id")) { elegir(m.texto("id")) } }
    }
}

@Composable
fun EditarIntegrante(i: JSONObject) {
    var nombre by remember { mutableStateOf(i.texto("nombre")) }
    var sobre by remember { mutableStateOf(i.texto("sobre")) }
    Formulario {
        Campo(nombre, { nombre = it }, "Nombre o apodo")
        Campo(sobre, { sobre = it }, "Algo para contar (opcional)", 3)
        Guardar("Guardar", nombre.isNotBlank()) { Nube.rpc("piedra_integrante_guardar", "p_id" to i.texto("id"), "p_nombre" to nombre, "p_sobre" to sobre) }
    }
}

fun compartir(c: Context, mensaje: String, codigo: String) = c.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain")
    .putExtra(Intent.EXTRA_TEXT, "$mensaje\n\n${codigo.chunked(4).joinToString("-")}\n\nSirve una sola vez."), "Mandar el código"))

@Composable
private fun Casas() {
    val c = LocalContext.current
    Box(Modifier.fillMaxSize()) {
        Segun(cargar("piedra_casas_lista"), "Todavía no hay casas. Cargá la tuya para poder elegirla al armar una juntada.") { v ->
            LazyColumn(contentPadding = margen, verticalArrangement = aire) {
                items((v as JSONArray).objetos(), { it.texto("id") }) { x ->
                    Tarjeta {
                        Text(x.texto("nombre"), style = MaterialTheme.typography.titleLarge)
                        if (x.texto("direccion").isNotBlank()) Text(x.texto("direccion"))
                        if (x.texto("notas").isNotBlank()) Chico(x.texto("notas"))
                        Row {
                            if (x.texto("direccion").isNotBlank()) TextButton({ abrirMapa(c, x.texto("direccion")) }) { Text("Cómo llegar") }
                            if (x.optBoolean("editable")) TextButton({ Estado.ir(Pantalla.EditarCasa(x)) }) { Text("Editar") }
                        }
                    }
                }
            }
        }
        BotonFlotante("Agregar casa") { Estado.ir(Pantalla.EditarCasa(null)) }
    }
}

@Composable
fun EditarCasa(x: JSONObject?) {
    var nombre by remember { mutableStateOf(x?.texto("nombre") ?: "") }
    var direccion by remember { mutableStateOf(x?.texto("direccion") ?: "") }
    var notas by remember { mutableStateOf(x?.texto("notas") ?: "") }
    Formulario {
        Campo(nombre, { nombre = it }, "Nombre. Ej.: Lo de Beto")
        Campo(direccion, { direccion = it }, "Dirección, con la ciudad")
        Campo(notas, { notas = it }, "Notas. Ej.: timbre 3B, entra auto", 2)
        Chico("La dirección la ve todo el grupo.")
        Guardar("Guardar", nombre.isNotBlank()) { Nube.rpc("piedra_casa_guardar", "p_id" to x?.texto("id"), "p_nombre" to nombre, "p_direccion" to direccion, "p_notas" to notas) }
        if (x != null) Borrar("Borrar casa", "¿Borrar ${x.texto("nombre")}?", "Las juntadas que eran ahí conservan el nombre.") { Nube.rpc("piedra_casa_borrar", "p_id" to x.texto("id")) }
    }
}

/* ---------- Juegos ---------- */

private fun jugadores(g: JSONObject): String {
    val a = g.texto("minimo"); val b = g.texto("maximo")
    return when { a.isBlank() && b.isBlank() -> ""; a == b -> "$a jugadores"; b.isBlank() -> "desde $a jugadores"; a.isBlank() -> "hasta $b jugadores"; else -> "$a a $b jugadores" }
}

@Composable
fun Juegos() {
    var cuantos by remember { mutableIntStateOf(0) }
    Box(Modifier.fillMaxSize()) {
        Segun(cargar("piedra_juegos_lista"), "Todavía no hay juegos. Cargá los que tenés para que el grupo sepa qué se puede jugar.") { v ->
            val juegos = (v as JSONArray).objetos().filter { g -> cuantos == 0 || ((g.isNull("minimo") || g.optInt("minimo") <= cuantos) && (g.isNull("maximo") || g.optInt("maximo") >= cuantos)) }
            LazyColumn(contentPadding = margen, verticalArrangement = aire) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(if (cuantos == 0) "¿Cuántos son?" else "Para $cuantos", Modifier.weight(1f), fontWeight = FontWeight.Medium)
                        if (cuantos > 0) TextButton({ cuantos = 0 }) { Text("Ver todos") }
                        OutlinedButton({ if (cuantos > 0) cuantos-- }, Modifier.size(48.dp), enabled = cuantos > 0, contentPadding = PaddingValues(0.dp)) { Text("−") }
                        Spacer(Modifier.width(8.dp))
                        OutlinedButton({ cuantos++ }, Modifier.size(48.dp), contentPadding = PaddingValues(0.dp)) { Text("+") }
                    }
                }
                if (juegos.isEmpty()) item { Text("Ninguno sirve para $cuantos.", color = Gris) }
                items(juegos, { it.texto("id") }) { g ->
                    Tarjeta(alTocar = if (g.optBoolean("editable")) ({ Estado.ir(Pantalla.EditarJuego(g)) }) else null) {
                        Text(g.texto("nombre"), style = MaterialTheme.typography.titleLarge)
                        val datos = listOf(jugadores(g), if (g.isNull("minutos")) "" else "${g.optInt("minutos")} min").filter { it.isNotBlank() }.joinToString(" · ")
                        if (datos.isNotBlank()) Text(datos)
                        if (g.texto("notas").isNotBlank()) Text(g.texto("notas"), color = Gris, maxLines = 3, overflow = TextOverflow.Ellipsis)
                        Chico(if (g.optBoolean("mio")) "Es tuyo" else "Lo tiene ${g.texto("duenio")}", Ambar)
                    }
                }
            }
        }
        BotonFlotante("Agregar juego") { Estado.ir(Pantalla.EditarJuego(null)) }
    }
}

@Composable
fun EditarJuego(g: JSONObject?) {
    var nombre by remember { mutableStateOf(g?.texto("nombre") ?: "") }
    var minimo by remember { mutableStateOf(g?.texto("minimo") ?: "") }
    var maximo by remember { mutableStateOf(g?.texto("maximo") ?: "") }
    var minutos by remember { mutableStateOf(g?.texto("minutos") ?: "") }
    var notas by remember { mutableStateOf(g?.texto("notas") ?: "") }
    @Composable fun RowScope.Numero(valor: String, nombre: String, alCambiar: (String) -> Unit) =
        OutlinedTextField(valor, { t -> alCambiar(t.filter { it.isDigit() }.take(3)) }, Modifier.weight(1f), label = { Text(nombre) }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
    Formulario {
        Campo(nombre, { nombre = it }, "Nombre del juego")
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Numero(minimo, "Mínimo") { minimo = it }; Numero(maximo, "Máximo") { maximo = it }; Numero(minutos, "Minutos") { minutos = it } }
        Chico("Mínimo y máximo de jugadores. Con eso la app sugiere qué jugar según cuántos van.")
        Campo(notas, { notas = it }, "Notas (opcional)", 3)
        Guardar("Guardar", nombre.isNotBlank()) {
            Nube.rpc("piedra_juego_guardar", "p_id" to g?.texto("id"), "p_nombre" to nombre, "p_minimo" to minimo.toIntOrNull(), "p_maximo" to maximo.toIntOrNull(), "p_minutos" to minutos.toIntOrNull(), "p_notas" to notas)
        }
        if (g != null) Borrar("Borrar juego", "¿Borrar ${g.texto("nombre")}?", "Sale de la lista del grupo.") { Nube.rpc("piedra_juego_borrar", "p_id" to g.texto("id")) }
    }
}

/* ---------- Mi cuenta ---------- */

@Composable
fun MiCuenta() {
    var salir by remember { mutableStateOf(false) }
    val yo = Estado.yo ?: return
    Formulario {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) { Inicial(yo.texto("nombre")); Text(yo.texto("nombre"), style = MaterialTheme.typography.headlineSmall) }
        if (yo.texto("sobre").isNotBlank()) Text(yo.texto("sobre"))
        if (Estado.esAdmin) Chico("Administrás el grupo.")
        PermisoAvisos()
        if (yo.has("id")) Boton({ Estado.ir(Pantalla.EditarIntegrante(yo)) }) { Text("Cambiar mi nombre") }
        TextButton({ salir = true }) { Text("Salir en este celular", color = Sangre) }
    }
    if (salir) Confirmar("¿Salir en este celular?", "Para volver a entrar como vos vas a necesitar un código de quien administra el grupo.", "Salir", { salir = false }) { Nube.rpc("piedra_salir"); Estado.cerrar() }
}

/** Lo único que pide código: la partida de D&D. */
@Composable
fun SinDnd() {
    var codigo by remember { mutableStateOf("") }
    var ocupado by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
        Text("Entrar a la partida", style = MaterialTheme.typography.headlineMedium)
        Text("Poné el código que te dio el DM. Se pide una sola vez.", color = Gris)
        OutlinedTextField(codigo, { codigo = it }, Modifier.fillMaxWidth(), label = { Text("Código de D&D") }, maxLines = 4)
        Boton({ ocupado = true; Estado.hacer({ ocupado = false }) { Estado.guardar(Nube.entrarADnd(codigo)); Estado.version++ } },
            Modifier.fillMaxWidth().height(52.dp), enabled = codigo.isNotBlank() && !ocupado) { Text(if (ocupado) "Entrando…" else "Entrar a la partida") }
    }
}
