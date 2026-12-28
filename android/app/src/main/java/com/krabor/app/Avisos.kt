package com.krabor.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

val enSegundoPlano = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
val ES: Locale = Locale.forLanguageTag("es-AR")

fun fechaLinda(iso: String): String = runCatching {
    OffsetDateTime.parse(iso.replace(' ', 'T')).atZoneSameInstant(ZoneId.systemDefault())
        .format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM, HH:mm", ES)).replaceFirstChar { it.uppercase() }
}.getOrDefault("")

class PiedraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Nube.iniciar(this)
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("reuniones", "Juntadas y reuniones", NotificationManager.IMPORTANCE_HIGH))
        Avisos.programar(this)
    }
}

/**
 * Notificaciones usando solo Supabase: la base anota los avisos y la app los busca.
 * Con la app abierta, cada minuto. Con la app cerrada, Android la deja mirar cada 15 minutos o más.
 */
object Avisos {
    private const val CADA = 15 * 60 * 1000L      // 15 minutos: es lo mínimo que permite Android
    private val candado = Mutex()

    fun programar(c: Context) {
        val agenda = c.getSystemService(JobScheduler::class.java)
        if (agenda.getPendingJob(1) != null) return
        agenda.schedule(JobInfo.Builder(1, ComponentName(c, RevisarAvisos::class.java)).setPeriodic(CADA)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build())
    }

    /** Busca avisos nuevos y los muestra. Devuelve si hubo alguno. */
    suspend fun revisar(c: Context): Boolean = candado.withLock {
        if (Nube.perfil == null) return false
        val r = Nube.rpc("piedra_avisos_nuevos", "p_desde" to Nube.ultimoAviso) as JSONObject
        val nuevos = r.lista("avisos")
        nuevos.forEach { a ->
            mostrar(c, a.texto("titulo"), listOf(fechaLinda(a.texto("fecha")), a.texto("texto")).filter { it.isNotBlank() }.joinToString("\n"), a.texto("ref"), a.texto("donde"), a.optInt("id"))
        }
        Nube.ultimoAviso = r.optLong("ultimo")
        nuevos.isNotEmpty()
    }

    private fun mostrar(c: Context, titulo: String, texto: String, id: String, donde: String, numero: Int) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val abrir = PendingIntent.getActivity(c, numero, Intent(c, MainActivity::class.java).putExtra("id", id).putExtra("donde", donde),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        c.getSystemService(NotificationManager::class.java).notify(numero,
            Notification.Builder(c, "reuniones").setSmallIcon(R.drawable.ic_dado).setColor(0xFF7A5700.toInt()).setContentTitle(titulo)
                .setContentText(texto).setStyle(Notification.BigTextStyle().bigText(texto)).setContentIntent(abrir).setAutoCancel(true).build())
    }

    /** Si el ahorro de batería frena a la app, los avisos pueden tardar horas. */
    fun frenada(c: Context) = !c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName)

    @SuppressLint("BatteryLife")
    fun pedirLibertad(c: Context) {
        runCatching { c.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${c.packageName}"))) }
            .onFailure { runCatching { c.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } }
    }
}

/** Android la despierta cada tanto, aunque la app esté cerrada. */
class RevisarAvisos : JobService() {
    private var tarea: Job? = null
    override fun onStartJob(p: JobParameters): Boolean {
        tarea = enSegundoPlano.launch { try { runCatching { Avisos.revisar(this@RevisarAvisos) } } finally { jobFinished(p, false) } }
        return true
    }
    override fun onStopJob(p: JobParameters): Boolean { tarea?.cancel(); return true }
}
