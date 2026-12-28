package com.krabor.app

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter

class Carga(val valor: Any?, val cargando: Boolean, val error: String?)

/** Muestra primero lo guardado y después lo actualiza desde la nube. */
@Composable
fun cargar(nombre: String, vararg args: Pair<String, Any?>): Carga {
    val clave = nombre + args.joinToString()
    var r by remember(clave) { mutableStateOf(Carga(null, true, null)) }
    LaunchedEffect(clave, Estado.version) {
        if (r.valor == null) Nube.guardado(nombre, *args)?.let { r = Carga(it, true, null) }
        r = try { Carga(Nube.rpcGuardando(nombre, *args), false, null) }
        catch (e: CancellationException) { throw e }
        catch (e: Exception) { if (e is ErrorNube && (e.sinSesion || e.sinDnd)) Estado.fallo(e); Carga(r.valor, false, e.message) }
    }
    return r
}

/** Resuelve los estados de una carga: esperando, error, vacío o contenido. */
@Composable
fun Segun(c: Carga, vacio: String, contenido: @Composable (Any) -> Unit) {
    val v = c.valor
    val sinNada = v == null || (v is org.json.JSONArray && v.length() == 0)
    Column(Modifier.fillMaxSize()) {
        if (!sinNada && c.error != null) Text("${c.error} Mostrando lo último guardado.", Modifier.fillMaxWidth().background(PanelAlto).padding(16.dp, 8.dp),
            color = Gris, style = MaterialTheme.typography.bodySmall)
        when {
            !sinNada -> contenido(v!!)
            c.cargando -> Box(Modifier.fillMaxSize(), Alignment.Center) { CircularProgressIndicator() }
            else -> Vacio(c.error ?: vacio)
        }
    }
}

@Composable
fun Vacio(texto: String) = Box(Modifier.fillMaxSize().padding(32.dp), Alignment.Center) { Text(texto, color = Gris, textAlign = TextAlign.Center) }

@Composable
fun Tarjeta(modifier: Modifier = Modifier, alTocar: (() -> Unit)? = null, contenido: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Panel)
        .then(if (alTocar != null) Modifier.clickable(onClick = alTocar) else Modifier).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp), content = contenido)

@Composable
fun Subtitulo(t: String, modifier: Modifier = Modifier) = Text(t, modifier.padding(top = 12.dp, bottom = 4.dp), color = Ambar, style = MaterialTheme.typography.titleMedium)

@Composable
fun Chico(t: String, color: Color = Gris, modifier: Modifier = Modifier) = Text(t, modifier, color = color, style = MaterialTheme.typography.bodySmall)

private fun conNegritas(t: String) = buildAnnotatedString {
    t.split("**").forEachIndexed { i, parte ->
        if (i % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(parte) }
        else parte.split("*").let { p ->
            if (p.size % 2 == 0) append(parte)
            else p.forEachIndexed { j, s -> if (j % 2 == 1) withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(s) } else append(s) }
        }
    }
}

/** Texto con títulos «#», listas y negritas. */
@Composable
fun TextoRico(texto: String) = SelectionContainer {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        texto.lines().filter { it.isNotBlank() }.forEach { l ->
            val t = l.trim()
            when {
                t.startsWith("#") -> Subtitulo(t.trimStart('#').trim().replace("**", ""))
                t.startsWith("- ") || t.startsWith("* ") -> Row {
                    Text("•", Modifier.padding(end = 8.dp), color = Ambar)
                    Text(conNegritas(t.drop(2).trim()))
                }
                else -> Text(conNegritas(t))
            }
        }
    }
}

/* ---------- Entrar ---------- */

@Composable
fun Unirse() {
    var nombre by remember { mutableStateOf("") }
    var apellido by remember { mutableStateOf("") }
    var codigo by remember { mutableStateOf("") }
    var conCodigo by remember { mutableStateOf(false) }
    var ocupado by remember { mutableStateOf(false) }
    val nombres = KeyboardOptions(capitalization = KeyboardCapitalization.Words)
    fun entrar(que: suspend () -> Unit) { ocupado = true; Estado.hacer({ ocupado = false }) { que(); Estado.yo = Nube.perfil } }
    Scaffold(containerColor = Fondo, snackbarHost = { SnackbarHost(Estado.mensajes) }) { borde ->
        Column(Modifier.padding(borde).consumeWindowInsets(borde).imePadding().fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
            Text("La Piedra Autista", Modifier.clip(RoundedCornerShape(12.dp)).background(LocalPaleta.current.fuerte).padding(16.dp, 10.dp), style = MaterialTheme.typography.headlineMedium)
            if (conCodigo) {
                Text("Pedile a quien administra el grupo un código para este celular.")
                OutlinedTextField(codigo, { codigo = it }, Modifier.fillMaxWidth(), label = { Text("Código") })
                Boton({ entrar { Nube.entrarConCodigo(codigo) } }, Modifier.fillMaxWidth().height(52.dp), enabled = codigo.isNotBlank() && !ocupado) { Text("Entrar") }
            } else {
                Text("Las juntadas, las casas, los juegos y la partida de D&D del grupo.")
                OutlinedTextField(nombre, { nombre = it }, Modifier.fillMaxWidth(), label = { Text("Nombre") }, singleLine = true, keyboardOptions = nombres)
                OutlinedTextField(apellido, { apellido = it }, Modifier.fillMaxWidth(), label = { Text("Apellido (opcional)") }, singleLine = true, keyboardOptions = nombres)
                Boton({ entrar { Nube.registrar(nombre, apellido) } }, Modifier.fillMaxWidth().height(52.dp), enabled = nombre.isNotBlank() && !ocupado) { Text(if (ocupado) "Entrando…" else "Entrar al grupo") }
            }
            TextButton({ conCodigo = !conCodigo }, Modifier.align(Alignment.CenterHorizontally)) { Text(if (conCodigo) "Soy nuevo en el grupo" else "Ya estaba y cambié de celular") }
        }
    }
}

/* ---------- Asistencia: la usan las juntadas y las reuniones de D&D ---------- */

fun momento(r: JSONObject): OffsetDateTime = OffsetDateTime.parse(r.texto("fecha").replace(' ', 'T'))

@Composable
fun Asistencia(mia: String, responder: suspend (String) -> Unit) {
    var ocupado by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), Arrangement.spacedBy(8.dp)) {
        listOf("si" to "Voy", "quizas" to "Quizás", "no" to "No puedo").forEach { (valor, nombre) ->
            val tocar = { ocupado = true; Estado.hacer({ ocupado = false }) { responder(valor) } }
            val m = Modifier.weight(1f).height(48.dp)
            if (mia == valor) Boton(tocar, m, enabled = !ocupado, contentPadding = PaddingValues(4.dp)) { Text(nombre, maxLines = 1) }
            else OutlinedButton(tocar, m, enabled = !ocupado, contentPadding = PaddingValues(4.dp)) { Text(nombre, maxLines = 1) }
        }
    }
}

@Composable
fun Respuestas(gente: List<JSONObject>) = listOf(Triple("si", "Van", Musgo), Triple("quizas", "Quizás", Hielo), Triple("no", "No pueden", Sangre), Triple("", "Sin responder", Gris)).forEach { (valor, titulo, color) ->
    val nombres = gente.filter { it.texto("respuesta") == valor }.map { it.texto("nombre") }
    if (nombres.isNotEmpty()) Chico("$titulo: ${nombres.joinToString()}", color)
}

/** Pide permiso para que el ahorro de batería no frene los avisos. Desaparece cuando ya está dado. */
@Composable
fun PermisoAvisos() {
    val c = LocalContext.current
    if (remember(Estado.version) { Avisos.frenada(c) }) Tarjeta {
        Text("Para que te lleguen los avisos con la app cerrada, dejala funcionar en segundo plano.")
        TextButton({ Avisos.pedirLibertad(c) }) { Text("Permitir") }
    }
}

@Composable
fun FechaYHora(fecha: LocalDateTime, alCambiar: (LocalDateTime) -> Unit) {
    val c = LocalContext.current
    val estilo = if (LocalPaleta.current.oscura) android.R.style.Theme_Material_Dialog_Alert else android.R.style.Theme_Material_Light_Dialog_Alert
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedButton({ DatePickerDialog(c, estilo, { _, a, m, d -> alCambiar(fecha.withDayOfMonth(1).withYear(a).withMonth(m + 1).withDayOfMonth(d)) }, fecha.year, fecha.monthValue - 1, fecha.dayOfMonth).show() },
            Modifier.weight(1f).height(52.dp)) { Text(fecha.format(DateTimeFormatter.ofPattern("EEE d MMM", ES))) }
        OutlinedButton({ TimePickerDialog(c, estilo, { _, h, m -> alCambiar(fecha.withHour(h).withMinute(m)) }, fecha.hour, fecha.minute, true).show() },
            Modifier.weight(1f).height(52.dp)) { Text(fecha.format(DateTimeFormatter.ofPattern("HH:mm"))) }
    }
}
