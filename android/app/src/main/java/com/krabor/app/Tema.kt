package com.krabor.app

import android.app.Activity
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.LocalActivity
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight

/**
 * Los colores de la app. Hay dos paletas: la de La Piedra (blanco y amarillo) y la de D&D (noche y ámbar).
 * Para cambiar un color de toda la app alcanza con tocarlo acá. El formato es 0xFF + el código de color (ej. FFC91F).
 */
class Paleta(
    val fondo: Color,         // fondo de las pantallas
    val barra: Color,         // barra de arriba
    val panel: Color,         // tarjetas y barra de abajo
    val panelAlto: Color,     // detalles sobre las tarjetas
    val texto: Color,
    val gris: Color,          // texto secundario
    val fuerte: Color,        // botones principales
    val sobreFuerte: Color,   // texto sobre los botones
    val acento: Color,        // títulos y textos destacados
    val elegido: Color,       // pestaña o filtro elegido
    val sobreElegido: Color,
    val bien: Color, val talvez: Color, val mal: Color,
    val linea: Color,
    val oscura: Boolean
)

val PaletaPiedra = Paleta(
    fondo = Color(0xFFFFFFFF), barra = Color(0xFFFFC91F), panel = Color(0xFFF6F5F1), panelAlto = Color(0xFFE9E6DD),
    texto = Color(0xFF1E1B12), gris = Color(0xFF625D50), fuerte = Color(0xFFFFC91F), sobreFuerte = Color(0xFF1E1B12),
    acento = Color(0xFF7A5700), elegido = Color(0xFFFFC91F), sobreElegido = Color(0xFF1E1B12),
    bien = Color(0xFF2B6E33), talvez = Color(0xFF2C5F8A), mal = Color(0xFFB3261E), linea = Color(0xFFCFCABD), oscura = false)

val PaletaDnd = Paleta(
    fondo = Color(0xFF12151C), barra = Color(0xFF12151C), panel = Color(0xFF1C212B), panelAlto = Color(0xFF272D3A),
    texto = Color(0xFFECE7DC), gris = Color(0xFFA9AFBC), fuerte = Color(0xFFE3A857), sobreFuerte = Color(0xFF12151C),
    acento = Color(0xFFE3A857), elegido = Color(0xFF4A3A20), sobreElegido = Color(0xFFE3A857),
    bien = Color(0xFF8FC08A), talvez = Color(0xFF9CC3E0), mal = Color(0xFFE5766B), linea = Color(0xFF454D5E), oscura = true)

val LocalPaleta = staticCompositionLocalOf { PaletaPiedra }

val Fondo: Color @Composable get() = LocalPaleta.current.fondo
val Panel: Color @Composable get() = LocalPaleta.current.panel
val PanelAlto: Color @Composable get() = LocalPaleta.current.panelAlto
val Hueso: Color @Composable get() = LocalPaleta.current.texto
val Gris: Color @Composable get() = LocalPaleta.current.gris
val Ambar: Color @Composable get() = LocalPaleta.current.acento
val Hielo: Color @Composable get() = LocalPaleta.current.talvez
val Musgo: Color @Composable get() = LocalPaleta.current.bien
val Sangre: Color @Composable get() = LocalPaleta.current.mal

private fun esquema(p: Paleta): ColorScheme = (if (p.oscura) darkColorScheme() else lightColorScheme()).copy(
    primary = p.acento, onPrimary = p.fondo, secondary = p.acento, onSecondary = p.fondo, background = p.fondo, onBackground = p.texto,
    surface = p.fondo, onSurface = p.texto, surfaceVariant = p.panelAlto, onSurfaceVariant = p.gris, surfaceTint = p.fondo,
    surfaceContainerLowest = p.fondo, surfaceContainerLow = p.panel, surfaceContainer = p.panel, surfaceContainerHigh = p.panel, surfaceContainerHighest = p.panelAlto,
    primaryContainer = p.elegido, onPrimaryContainer = p.sobreElegido, secondaryContainer = p.elegido, onSecondaryContainer = p.sobreElegido,
    error = p.mal, outline = p.gris, outlineVariant = p.linea)

/** D&D usa títulos con serifa, como un libro viejo; La Piedra, letra gruesa y simple. */
private fun letras(p: Paleta) = Typography().let { t ->
    fun TextStyle.titulo() = if (p.oscura) copy(fontFamily = FontFamily.Serif, fontWeight = FontWeight.SemiBold) else copy(fontWeight = FontWeight.Bold)
    t.copy(headlineMedium = t.headlineMedium.titulo(), headlineSmall = t.headlineSmall.titulo(), titleLarge = t.titleLarge.titulo(), titleMedium = t.titleMedium.titulo())
}
private val letrasPiedra = letras(PaletaPiedra)
private val letrasDnd = letras(PaletaDnd)

@Composable
fun Tema(p: Paleta, contenido: @Composable () -> Unit) {
    val actividad: Activity? = LocalActivity.current
    LaunchedEffect(p) {
        val nada = android.graphics.Color.TRANSPARENT
        val barra = if (p.oscura) SystemBarStyle.dark(nada) else SystemBarStyle.light(nada, nada)
        (actividad as? ComponentActivity)?.enableEdgeToEdge(barra, barra)
    }
    CompositionLocalProvider(LocalPaleta provides p) {
        MaterialTheme(remember(p) { esquema(p) }, typography = if (p.oscura) letrasDnd else letrasPiedra) { Surface(color = p.fondo, content = contenido) }
    }
}

/** Botón principal con el color fuerte de la paleta. */
@Composable
fun Boton(alTocar: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, contentPadding: PaddingValues = ButtonDefaults.ContentPadding, contenido: @Composable RowScope.() -> Unit) =
    Button(alTocar, modifier, enabled, contentPadding = contentPadding, content = contenido,
        colors = ButtonDefaults.buttonColors(containerColor = LocalPaleta.current.fuerte, contentColor = LocalPaleta.current.sobreFuerte))
