package com.krabor.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Pantallas que se abren encima de las pestañas. */
sealed interface Pantalla {
    // La Piedra
    data class Juntada(val id: String) : Pantalla
    data class EditarJuntada(val juntada: JSONObject?) : Pantalla
    data class EditarCasa(val casa: JSONObject?) : Pantalla
    data class EditarJuego(val juego: JSONObject?) : Pantalla
    data class Integrante(val id: String) : Pantalla
    data class EditarIntegrante(val integrante: JSONObject) : Pantalla
    data object MiCuenta : Pantalla
    // Dungeons & Dragons
    data class Ficha(val id: String) : Pantalla
    data class Entrada(val id: String, val titulo: String) : Pantalla
    data class Grupo(val seccion: String, val grupo: String) : Pantalla
    data class EditarReunion(val reunion: JSONObject?) : Pantalla
    data object Mesa : Pantalla
}

/** Estado de la app mientras está abierta. */
object Estado {
    var yo by mutableStateOf<JSONObject?>(null)     // quién soy en el grupo
    val perfil: JSONObject? get() = yo?.optJSONObject("dnd")   // quién soy en D&D (null = no juego)
    val esDm get() = perfil?.optBoolean("es_dm") == true
    val esAdmin get() = yo?.optBoolean("admin") == true

    var enDnd by mutableStateOf(false)              // false = La Piedra, true = Dungeons & Dragons
    var pestana by mutableIntStateOf(0)             // pestaña de La Piedra
    var pestanaDnd by mutableIntStateOf(0)          // pestaña de D&D
    val pila = mutableStateListOf<Pantalla>()
    var version by mutableIntStateOf(0)             // sube para volver a pedir los datos
    var visible = false
    var seccionWiki by mutableStateOf("partidas")
    val mensajes = SnackbarHostState()

    fun ir(p: Pantalla) { pila.add(p) }
    fun volver() { pila.removeLastOrNull() }
    fun avisar(t: String) { enSegundoPlano.launch { mensajes.currentSnackbarData?.dismiss(); mensajes.showSnackbar(t) } }
    fun cerrar() { Nube.olvidar(); yo = null; pila.clear(); pestana = 0; pestanaDnd = 0; enDnd = false; Charla.limpiar() }
    fun guardar(p: JSONObject) {
        if (p.isNull("dnd")) { Nube.olvidarDnd(); Charla.limpiar() }
        Nube.perfil = p; yo = p
    }

    /** Hace algo contra la nube mostrando el error si falla. */
    fun hacer(alTerminar: () -> Unit = {}, que: suspend () -> Unit) {
        enSegundoPlano.launch {
            try { que() } catch (e: CancellationException) { throw e } catch (e: Exception) { fallo(e) } finally { alTerminar() }
        }
    }
    fun fallo(e: Exception) {
        if (e is ErrorNube && e.sinSesion) cerrar()
        if (e is ErrorNube && e.sinDnd) { pila.clear(); enDnd = false; version++ }
        avisar(e.message ?: "Algo salió mal.")
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // La primera versión guardaba solo el perfil de D&D
        Estado.yo = Nube.perfil?.let { if (it.has("dnd")) it else JSONObject().put("nombre", it.texto("nombre")).put("admin", it.optBoolean("es_dm")).put("dnd", it) }
        atender(intent)
        setContent {
            Tema(if (Estado.enDnd && Estado.yo != null) PaletaDnd else PaletaPiedra) {
                if (Estado.yo == null) Unirse() else Principal()
            }
        }
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); atender(intent) }
    override fun onStart() { super.onStart(); Estado.visible = true; Estado.version++ }
    override fun onStop() { super.onStop(); Estado.visible = false }

    /** Abre lo que corresponde al tocar una notificación. */
    private fun atender(i: Intent?) {
        val id = i?.getStringExtra("id") ?: return
        Estado.pila.clear()
        Estado.enDnd = i.getStringExtra("donde") == "dnd"
        if (Estado.enDnd) Estado.pestanaDnd = 0 else { Estado.pestana = 0; Estado.ir(Pantalla.Juntada(id)) }
        i.removeExtra("id")
    }
}

private data class Pestana(val nombre: String, val icono: ImageVector)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun Principal() {
    val c = LocalContext.current
    val permiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) { if (Build.VERSION.SDK_INT >= 33) permiso.launch(Manifest.permission.POST_NOTIFICATIONS) }
    LaunchedEffect(Unit) {   // con la app abierta, mira si hay avisos cada minuto
        while (true) {
            if (Estado.visible) try { if (Avisos.revisar(c)) Estado.version++ } catch (e: CancellationException) { throw e } catch (_: Exception) {}
            delay(60_000)
        }
    }
    LaunchedEffect(Estado.version) {
        try { Estado.guardar(Nube.rpc("piedra_perfil") as JSONObject) }
        catch (e: ErrorNube) { Estado.fallo(e) } catch (_: SinConexion) {}
    }

    fun icono(id: Int): @Composable () -> ImageVector = { ImageVector.vectorResource(id) }
    val dnd = Estado.enDnd
    val pestanas = if (dnd) listOf(Pestana("Reuniones", Icons.Default.DateRange), Pestana(if (Estado.esDm) "Personajes" else "Mi ficha", Icons.Default.Person),
        Pestana("Wiki", icono(R.drawable.ic_libro)()), Pestana("Oráculo", icono(R.drawable.ic_oraculo)()))
    else listOf(Pestana("Juntadas", Icons.Default.DateRange), Pestana("Grupo", icono(R.drawable.ic_grupo)()),
        Pestana("Juegos", icono(R.drawable.ic_dado)()), Pestana("D&D", icono(R.drawable.ic_d20)()))
    val actual = if (dnd) Estado.pestanaDnd else Estado.pestana
    val arriba = Estado.pila.lastOrNull()
    val salirDeDnd = { Estado.pila.clear(); Estado.enDnd = false }

    BackHandler(arriba != null || actual != 0 || dnd) {
        when {
            arriba != null -> Estado.volver()
            actual != 0 -> if (dnd) Estado.pestanaDnd = 0 else Estado.pestana = 0
            else -> salirDeDnd()
        }
    }
    val titulo = when (arriba) {
        null -> if (dnd && Estado.perfil == null) "Dungeons & Dragons" else if (dnd) pestanas[actual].nombre else if (actual == 0) "La Piedra Autista" else pestanas[actual].nombre
        is Pantalla.Juntada -> "Juntada"
        is Pantalla.EditarJuntada -> if (arriba.juntada == null) "Nueva juntada" else "Editar juntada"
        is Pantalla.EditarCasa -> if (arriba.casa == null) "Nueva casa" else "Editar casa"
        is Pantalla.EditarJuego -> if (arriba.juego == null) "Nuevo juego" else "Editar juego"
        is Pantalla.Integrante -> "Integrante"
        is Pantalla.EditarIntegrante -> "Editar datos"
        Pantalla.MiCuenta -> "Mi cuenta"
        is Pantalla.Ficha -> "Ficha"
        is Pantalla.Entrada -> arriba.titulo
        is Pantalla.Grupo -> arriba.grupo
        is Pantalla.EditarReunion -> if (arriba.reunion == null) "Nueva reunión" else "Editar reunión"
        Pantalla.Mesa -> "Mesa"
    }
    val editando = arriba is Pantalla.EditarJuntada || arriba is Pantalla.EditarCasa || arriba is Pantalla.EditarJuego || arriba is Pantalla.EditarIntegrante || arriba is Pantalla.EditarReunion
    Scaffold(
        containerColor = Fondo,
        snackbarHost = { SnackbarHost(Estado.mensajes) },
        topBar = {
            val p = LocalPaleta.current
            TopAppBar(title = { Text(titulo, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = p.barra, titleContentColor = p.texto, navigationIconContentColor = p.texto, actionIconContentColor = p.texto),
                navigationIcon = {
                    if (arriba != null) IconButton({ Estado.volver() }) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Volver") }
                    else if (dnd) IconButton(salirDeDnd) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Volver a La Piedra") }
                },
                actions = {
                    if (!editando) IconButton({ Estado.version++ }) { Icon(Icons.Default.Refresh, "Actualizar") }
                    if (arriba == null && !dnd) IconButton({ Estado.ir(Pantalla.MiCuenta) }) { Icon(Icons.Default.Settings, "Mi cuenta") }
                    if (arriba == null && dnd && Estado.esDm) IconButton({ Estado.ir(Pantalla.Mesa) }) { Icon(Icons.Default.Settings, "Mesa") }
                })
        },
        bottomBar = {
            if (arriba == null && !(dnd && Estado.perfil == null)) NavigationBar(containerColor = Panel) {
                pestanas.forEachIndexed { i, p ->
                    NavigationBarItem(actual == i, {
                        if (dnd) Estado.pestanaDnd = i
                        else if (i == 3) Estado.enDnd = true      // D&D abre su propia sección
                        else Estado.pestana = i
                    }, { Icon(p.icono, null, Modifier.size(24.dp)) }, label = { Text(p.nombre, maxLines = 1) },
                        colors = NavigationBarItemDefaults.colors(selectedTextColor = Hueso))
                }
            }
        }
    ) { borde ->
        Box(Modifier.padding(borde).consumeWindowInsets(borde).imePadding().fillMaxSize()) {
            when (arriba) {
                null -> if (dnd) {
                    if (Estado.perfil == null) SinDnd()
                    else when (actual) { 0 -> Reuniones(); 1 -> Fichas(); 2 -> Wiki(); else -> Oraculo() }
                } else when (actual) { 0 -> Juntadas(); 1 -> GrupoYCasas(); else -> Juegos() }
                is Pantalla.Juntada -> VerJuntada(arriba.id)
                is Pantalla.EditarJuntada -> EditarJuntada(arriba.juntada)
                is Pantalla.EditarCasa -> EditarCasa(arriba.casa)
                is Pantalla.EditarJuego -> EditarJuego(arriba.juego)
                is Pantalla.Integrante -> VerIntegrante(arriba.id)
                is Pantalla.EditarIntegrante -> EditarIntegrante(arriba.integrante)
                Pantalla.MiCuenta -> MiCuenta()
                is Pantalla.Ficha -> VerFicha(arriba.id)
                is Pantalla.Entrada -> VerEntrada(arriba.id)
                is Pantalla.Grupo -> VerGrupo(arriba.seccion, arriba.grupo)
                is Pantalla.EditarReunion -> EditarReunion(arriba.reunion)
                Pantalla.Mesa -> Mesa()
            }
        }
    }
}
