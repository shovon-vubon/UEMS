package org.uems.agenda

import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

internal fun widgetConnection(origin: String, token: String? = null, setup: Boolean = false, register: Boolean = false): HttpURLConnection {
    val trustedOrigin = secureOrigin(origin, BuildConfig.DEBUG)
    val widgetUrl = if (trustedOrigin in setOf("https://uems-production-3d598.web.app","https://uems-production-3d598.firebaseapp.com")) "https://mkfihroejvfigzahtqtj.supabase.co/functions/v1/api/widget" else trustedOrigin+"/api/widget"
    val endpoint = if (register) widgetUrl.removeSuffix("api/widget") + "widget-refresh/register"
                   else widgetUrl + if (setup) "/setup" else ""
    val connection = URL(endpoint).openConnection() as HttpURLConnection
    try {
        connection.requestMethod="POST"; connection.instanceFollowRedirects=false; connection.doOutput=true
        connection.connectTimeout=5000; connection.readTimeout=5000
        connection.setRequestProperty("Content-Type","application/json")
        if(widgetUrl.startsWith("https://mkfihroejvfigzahtqtj.supabase.co/")) {
            val discovery=URL(trustedOrigin+"/uems-gateway.json").openConnection() as HttpURLConnection
            try {
                discovery.instanceFollowRedirects=false
                discovery.connectTimeout=5000
                discovery.readTimeout=5000
                require(discovery.responseCode==200)
                val key=JSONObject(discovery.inputStream.bufferedReader().use { it.readText() }).getString("anon")
                connection.setRequestProperty("Authorization","Bearer "+key)
            } finally { discovery.disconnect() }
            if (token != null) connection.setRequestProperty("X-UEMS-Authorization","Bearer "+token)
        } else if (token != null) connection.setRequestProperty("Authorization","Bearer "+token)
        return connection
    } catch (error: Exception) { connection.disconnect(); throw error }
}
