package com.krabor.nativo

import android.annotation.SuppressLint
import android.app.job.JobScheduler
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Lo poco que React Native no trae: la sesión de la versión anterior (en Kotlin) y el permiso de batería. */
class PiedraNativoModule : Module() {
    private val c: Context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    private val viejas get() = c.getSharedPreferences("krabor", Context.MODE_PRIVATE)

    override fun definition() = ModuleDefinition {
        Name("PiedraNativo")

        /** La variante de prueba se conecta al servidor de la PC. */
        Constant("esPrueba") { c.packageName.endsWith(".prueba") }

        /** Lo que guardaba la versión 2. Todo como texto; vacío si no había nada. */
        Function("leerSesionVieja") { viejas.all.mapValues { it.value.toString() } }

        /** Se llama recién cuando todo quedó guardado en el lugar nuevo. */
        Function("borrarSesionVieja") {
            viejas.edit().clear().commit()
            c.filesDir.resolve("guardado").deleteRecursively()
            // La versión 2 dejaba programada una tarea que ya no existe
            val agenda = c.getSystemService(JobScheduler::class.java)
            agenda.allPendingJobs.filter { it.service.className.endsWith(".RevisarAvisos") }.forEach { agenda.cancel(it.id) }
        }

        /** Si el ahorro de batería frena a la app, los avisos pueden tardar horas. */
        Function("bateriaFrenada") { !c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName) }

        Function("pedirBateria") { pedirBateria() }
    }

    @SuppressLint("BatteryLife")
    private fun pedirBateria() {
        val desde = appContext.currentActivity ?: return
        runCatching { desde.startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${c.packageName}"))) }
            .onFailure { runCatching { desde.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } }
    }
}
