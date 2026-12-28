package com.krabor.app

import android.content.Context
import android.content.SharedPreferences
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ErrorNube(mensaje: String, val sinSesion: Boolean = false, val sinDnd: Boolean = false, val codigo: Int = 0) : Exception(mensaje)
class SinConexion : Exception("No hay conexión. Revisá internet.")

/** Conexión directa con Supabase. Cada celular tiene su propia sesión; la base decide qué puede ver. */
object Nube {
    private lateinit var prefs: SharedPreferences
    private lateinit var carpeta: File
    private val candado = Mutex()

    private const val url = BuildConfig.SUPABASE_URL
    private const val llave = BuildConfig.SUPABASE_LLAVE
    var perfil: JSONObject?
        get() = prefs.getString("perfil", null)?.let { JSONObject(it) }
        set(v) = prefs.edit().putString("perfil", v?.toString()).apply()

    /** Hasta qué aviso ya se mostró (null = recién instalada). */
    var ultimoAviso: Long?
        get() = if (prefs.contains("aviso")) prefs.getLong("aviso", 0) else null
        set(v) = prefs.edit().putLong("aviso", v ?: 0).apply()

    fun iniciar(c: Context) {
        prefs = c.getSharedPreferences("krabor", Context.MODE_PRIVATE)
        carpeta = File(c.filesDir, "guardado").apply { mkdirs() }
    }

    private suspend fun pedir(ruta: String, cuerpo: String, token: String?, espera: Int = 20000): String = withContext(Dispatchers.IO) {
        val (codigo, texto) = try {
            val c = URL(url + ruta).openConnection() as HttpURLConnection
            try {
                c.requestMethod = "POST"
                c.connectTimeout = 15000
                c.readTimeout = espera
                c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.setRequestProperty("apikey", llave)
                if (token != null) c.setRequestProperty("Authorization", "Bearer $token")
                c.outputStream.use { it.write(cuerpo.toByteArray()) }
                val n = c.responseCode
                n to ((if (n < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: "")
            } finally { c.disconnect() }
        } catch (e: IOException) { throw SinConexion() }
        if (codigo >= 400) {
            val e = runCatching { JSONObject(texto) }.getOrNull()
            if (e?.optString("error_code") == "anonymous_provider_disabled") throw ErrorNube("El DM tiene que activar «Allow anonymous sign-ins» en Supabase.")
            val m = e?.optString("message")?.ifBlank { null } ?: e?.optString("msg")?.ifBlank { null }
            if (e?.optString("code") == "PGRST202") throw ErrorNube("Falta actualizar la base de datos: hay que correr 2-la-piedra.sql en Supabase.")
            throw ErrorNube(m ?: "El servidor respondió con un error ($codigo).", e?.optString("hint") == "sin_grupo" || codigo == 401, e?.optString("hint") == "sin_sesion", codigo)
        }
        texto
    }

    private fun guardarSesion(texto: String): String {
        val s = JSONObject(texto)
        prefs.edit().putString("acceso", s.getString("access_token")).putString("renovar", s.getString("refresh_token"))
            .putLong("vence", System.currentTimeMillis() + s.optLong("expires_in", 3600) * 1000).apply()
        return s.getString("access_token")
    }

    private suspend fun token(): String = candado.withLock {
        val renovar = prefs.getString("renovar", null) ?: throw ErrorNube("Este celular no está unido al grupo.", true)
        if (prefs.getLong("vence", 0) - 60000 > System.currentTimeMillis()) return prefs.getString("acceso", "")!!
        try { guardarSesion(pedir("/auth/v1/token?grant_type=refresh_token", JSONObject().put("refresh_token", renovar).toString(), null)) }
        catch (e: ErrorNube) { throw if (e.codigo !in listOf(400, 401, 403)) ErrorNube("El servidor no responde. Probá en un rato.") else ErrorNube("La sesión de este celular venció. Pedí otra invitación.", true) }
    }

    /** Llama a una función de la base. Devuelve JSONObject, JSONArray, String o null. */
    suspend fun rpc(nombre: String, vararg args: Pair<String, Any?>): Any? = leer(rpcTexto(nombre, *args))

    private suspend fun rpcTexto(nombre: String, vararg args: Pair<String, Any?>): String {
        val cuerpo = JSONObject()
        args.forEach { (k, v) -> cuerpo.put(k, v ?: JSONObject.NULL) }
        return pedir("/rest/v1/rpc/$nombre", cuerpo.toString(), token())
    }

    private fun leer(t: String): Any? = if (t.isBlank()) null else JSONTokener(t).nextValue().takeIf { it != JSONObject.NULL }

    private fun archivo(nombre: String, args: Array<out Pair<String, Any?>>) =
        File(carpeta, (nombre + args.joinToString { it.second.toString() }).replace(Regex("[^A-Za-z0-9_]"), "_").takeLast(120))

    /** Lo último que se vio, para abrir rápido y sin conexión. */
    suspend fun guardado(nombre: String, vararg args: Pair<String, Any?>): Any? = withContext(Dispatchers.IO) {
        runCatching { leer(archivo(nombre, args).readText()) }.getOrNull()
    }

    suspend fun rpcGuardando(nombre: String, vararg args: Pair<String, Any?>): Any? {
        val t = rpcTexto(nombre, *args)
        return withContext(Dispatchers.IO) { runCatching { archivo(nombre, args).writeText(t) }; leer(t) }
    }

    suspend fun funcion(nombre: String, vararg args: Pair<String, Any?>): JSONObject =
        JSONObject(pedir("/functions/v1/$nombre", JSONObject(args.toMap()).toString(), token(), 150000))

    /** Crea la sesión de este celular la primera vez. */
    private suspend fun abrirSesion() { if (prefs.getString("renovar", null) == null) guardarSesion(pedir("/auth/v1/signup", "{}", null)) }

    suspend fun registrar(nombre: String, apellido: String) {
        abrirSesion()
        perfil = rpc("piedra_registrar", "p_nombre" to nombre, "p_apellido" to apellido) as JSONObject
    }

    /** Para quien ya estaba en el grupo y cambió de celular. */
    suspend fun entrarConCodigo(texto: String) {
        abrirSesion()
        perfil = rpc("piedra_unirse", "p_codigo" to codigo(texto)) as JSONObject
    }

    suspend fun entrarADnd(texto: String) = rpc("piedra_dnd_entrar", "p_codigo" to codigo(texto)) as JSONObject

    /** Acepta el código solo o un mensaje entero que lo contenga (también las invitaciones viejas, KRABOR.…). */
    private fun codigo(texto: String): String {
        Regex("(?:KRABOR|PIEDRA)\\.([A-Za-z0-9_-]+)").find(texto)?.let { v ->
            runCatching { return JSONObject(String(Base64.decode(v.groupValues[1], Base64.URL_SAFE or Base64.NO_PADDING))).getString("c") }
        }
        return Regex("(?i)\\b[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}\\b").find(texto)?.value ?: texto
    }

    /** Borra del celular lo guardado de D&D cuando se pierde el acceso. */
    fun olvidarDnd() { carpeta.listFiles { f -> f.name.startsWith("krabor_") }?.forEach { it.delete() } }

    fun olvidar() {
        prefs.edit().clear().commit()
        carpeta.listFiles()?.forEach { it.delete() }
    }
}

fun JSONArray.objetos(): List<JSONObject> = List(length()) { getJSONObject(it) }
fun JSONObject.lista(k: String): List<JSONObject> = optJSONArray(k)?.objetos() ?: emptyList()
fun JSONObject.texto(k: String): String = if (isNull(k)) "" else optString(k)
