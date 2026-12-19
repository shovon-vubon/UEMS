package org.uems.agenda

import android.content.Context
import androidx.work.*
import com.google.android.gms.tasks.Tasks
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.util.concurrent.TimeUnit

internal fun registerAgenda(context: Context) {
    val request = OneTimeWorkRequestBuilder<RegisterAgenda>()
        .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
        .build()
    WorkManager.getInstance(context).enqueueUniqueWork("agenda-register", ExistingWorkPolicy.REPLACE, request)
}

class RegisterAgenda(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        return try {
            val (origin, code) = Device(applicationContext).read() ?: return Result.success()
            if (origin !in setOf("https://uems-production-3d598.web.app", "https://uems-production-3d598.firebaseapp.com"))
                return Result.success()
            val address = Tasks.await(FirebaseMessaging.getInstance().token, 20, TimeUnit.SECONDS)
            val conn = widgetConnection(origin, code, register = true)
            try {
                conn.outputStream.use { it.write(JSONObject().put("address", address).toString().toByteArray()) }
                when (conn.responseCode) {
                    in 200..299, 401, 403 -> Result.success()
                    else -> retryLater()
                }
            } finally { conn.disconnect() }
        } catch (_: Exception) { retryLater() }
    }
    private fun retryLater() = if (runAttemptCount < 4) Result.retry() else Result.failure()
}

class AgendaMessaging : FirebaseMessagingService() {
    override fun onNewToken(token: String) = registerAgenda(this)
    override fun onMessageReceived(message: RemoteMessage) {
        if (message.data["action"] == "refresh") refresh()
    }
    override fun onDeletedMessages() = refresh()
    private fun refresh() {
        val work = OneTimeWorkRequestBuilder<AgendaUpdate>()
            .setInputData(workDataOf("register" to false))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setInitialDelay(1, TimeUnit.SECONDS).build()
        WorkManager.getInstance(this).enqueueUniqueWork("agenda-push", ExistingWorkPolicy.REPLACE, work)
    }
}
