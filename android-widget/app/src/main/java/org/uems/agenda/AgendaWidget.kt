package org.uems.agenda

import java.net.HttpURLConnection
import java.net.URL

internal fun widgetConnection(origin: String, token: String): HttpURLConnection {
    val connection = URL(secureOrigin(origin, BuildConfig.DEBUG) + "/api/widget").openConnection() as HttpURLConnection
    return connection.apply {
        requestMethod = "POST"
        instanceFollowRedirects = false
        doOutput = true
        connectTimeout = 5000
        readTimeout = 5000
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty("Authorization", "Bearer " + token)
    }
}
