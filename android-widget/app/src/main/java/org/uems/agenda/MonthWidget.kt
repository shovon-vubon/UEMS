package org.uems.agenda

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.datastore.preferences.core.*
import androidx.glance.*
import androidx.glance.action.*
import androidx.glance.appwidget.*
import androidx.glance.appwidget.action.*
import androidx.glance.appwidget.state.*
import androidx.glance.layout.*
import androidx.glance.semantics.*
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.widget.RemoteViews
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import androidx.glance.text.*
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate
import java.time.Instant
import java.time.ZoneId
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.appwidget.lazy.items
import androidx.work.Constraints
import androidx.work.NetworkType
import androidx.work.WorkManager
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.ExistingWorkPolicy
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.OneTimeWorkRequestBuilder
import java.util.concurrent.TimeUnit
import java.time.format.DateTimeFormatter

private val refreshKey = longPreferencesKey("agenda-refresh")
class AgendaReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget = AgendaWidget()
    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        registerAgenda(context)
        val network = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val periodic = PeriodicWorkRequestBuilder<AgendaUpdate>(30, TimeUnit.MINUTES)
            .setConstraints(network).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork("agenda-network", ExistingPeriodicWorkPolicy.KEEP, periodic)
    }
    override fun onDisabled(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork("agenda-network")
        WorkManager.getInstance(context).cancelUniqueWork("agenda-midnight")
        super.onDisabled(context)
    }
    override fun onReceive(context:Context, intent:Intent) {
        when (intent.action) {
            Intent.ACTION_DATE_CHANGED, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                onEnabled(context)
                WorkManager.getInstance(context).enqueue(OneTimeWorkRequestBuilder<AgendaUpdate>().build())
            }
            else -> super.onReceive(context,intent)
        }
    }
}

class AgendaUpdate(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        if (inputData.getBoolean("register", true)) registerAgenda(applicationContext)
        refreshCalendars(applicationContext)
        return Result.success()
    }
}

class RefreshAgenda : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        refreshCalendars(context)
    }
}

internal suspend fun refreshCalendars(context: Context) {
    for (id in GlanceAppWidgetManager(context).getGlanceIds(AgendaWidget::class.java)) {
        updateAppWidgetState(context, id) { it[refreshKey] = System.nanoTime() }
        AgendaWidget().update(context, id)
    }
}

internal data class Appointment(val id:String, val title:String, val start:Instant, val end:Instant,
    val allDay:Boolean, val important:Boolean, val location:String)
internal fun forDay(events:List<Appointment>, day:LocalDate, zone:ZoneId):List<Appointment> {
    val from = day.atStartOfDay(zone).toInstant()
    val until = day.plusDays(1).atStartOfDay(zone).toInstant()
    return events.filter { it.start < until && it.end > from }.distinctBy { it.id }.sortedBy { it.start }
}
private data class Agenda(val today:LocalDate, val origin:String, val name:String,
    val zone:ZoneId, val events:List<Appointment>)
private fun request(prefs:Preferences) = prefs[refreshKey] ?: 0L
private data class Result(val page: Agenda? = null, val message:String = "", val retryable:Boolean = false)

private fun fetch(context:Context):Result {
    val (origin, token) = Device(context).read() ?: return Result(message = "Connect this widget in UEMS Settings.")
    val connection = widgetConnection(origin, token)
    try {
        connection.outputStream.use { it.write("{}".toByteArray()) }
        when (connection.responseCode) {
            401, 403 -> {
                Device(context).clearIfPaired(origin, token)
                return Result(message = "Reconnect this widget in UEMS Settings.")
            }
            200 -> Unit
            in 500..599 -> return Result(message = "Calendar unavailable. Tap to retry.", retryable = true)
            else -> return Result(message = "Calendar unavailable. Tap to retry.")
        }
        val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        val today = LocalDate.parse(json.getString("today"))
        val zone = ZoneId.of(json.getString("zone"))
        val next = today.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        val midnight = OneTimeWorkRequestBuilder<AgendaUpdate>()
            .setInitialDelay((next - System.currentTimeMillis()).coerceAtLeast(1000), TimeUnit.MILLISECONDS).build()
        WorkManager.getInstance(context).enqueueUniqueWork("agenda-midnight", ExistingWorkPolicy.REPLACE, midnight)
        val items = json.getJSONArray("events")
        val events = List(items.length()) { i ->
            val item = items.getJSONObject(i)
            Appointment(item.getString("id"), item.getString("title"),
                Instant.parse(item.getString("starts")), Instant.parse(item.getString("ends")),
                item.getBoolean("all_day"), item.getString("priority") != "Normal", item.optString("location"))
        }
        if (Device(context).read() != (origin to token)) return Result(message="Reconnect in Settings.")
        return Result(Agenda(today, origin, json.getString("organization"), zone, events))
    } finally { connection.disconnect() }
}

internal suspend fun <T> retryAgenda(retryable: (T) -> Boolean, load: suspend () -> T): T {
    val first = load()
    if (!retryable(first)) return first
    delay(1500)
    return load()
}

// Glance composes each launcher size separately. Share reads only for this widget session.
private class AgendaReader(private val context: Context) {
    private val mutex = Mutex()
    private var cached: Pair<Long, Result>? = null
    suspend fun read(key: Long): Result = mutex.withLock {
        cached?.takeIf { it.first == key }?.second ?: withContext(Dispatchers.IO) {
            retryAgenda<Result>({ it.retryable }) {
                try { fetch(context) }
                catch (cancelled: CancellationException) { throw cancelled }
                catch (_: java.io.IOException) { Result(message = "Calendar unavailable. Tap to retry.", retryable = true) }
                catch (_: Exception) { Result(message = "Open UEMS Settings to reconnect the widget.") }
            }
        }.also { cached = key to it }
    }
}

internal enum class AgendaLayout(val minimum: DpSize, val textLines: Int) {
    Compact(DpSize(160.dp, 155.dp), 0),
    Standard(DpSize(210.dp, 235.dp), 1),
    Expanded(DpSize(290.dp, 345.dp), 2);

    companion object {
        fun forSize(size: DpSize) = entries.lastOrNull {
            size.width >= it.minimum.width && size.height >= it.minimum.height
        } ?: Compact
    }
}

class AgendaWidget : GlanceAppWidget() {
    override val sizeMode = SizeMode.Responsive(AgendaLayout.entries.map { it.minimum }.toSet())

    override fun onCompositionError(context: Context, glanceId: GlanceId, appWidgetId: Int, throwable: Throwable) {
        // Bypass Glance when composition itself failed. Never log exception data or agenda contents.
        val fallback = RemoteViews(context.packageName, R.layout.agenda_status)
        fallback.setTextViewText(R.id.agenda_message, context.getString(R.string.widget_recovery))
        fallback.setOnClickPendingIntent(R.id.agenda_status, PendingIntent.getActivity(
            context, appWidgetId, Intent(context, PairActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        ))
        AppWidgetManager.getInstance(context).updateAppWidget(appWidgetId, fallback)
    }

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val reader = AgendaReader(context)
        provideContent {
            val key = request(currentState<Preferences>())
            key(key) {
                val updates = remember(key) { kotlinx.coroutines.flow.flow { emit(reader.read(key)) } }
                val result by updates.collectAsState(Result(message = context.getString(R.string.widget_loading)))
                val page = result.page
                val shell = GlanceModifier.fillMaxSize().cornerRadius(16.dp).background(Color(0xfff5f8ff)).padding(5.dp)
                if (page != null) AgendaList(shell, page)
                else Box(shell.clickable(actionRunCallback<RefreshAgenda>()), contentAlignment = Alignment.Center) {
                    Text(result.message, style = TextStyle(color = ink, fontSize = 14.sp))
                }
            }
        }
    }
}

private val ink = ColorProvider(Color(0xff1c293a))
private val muted = ColorProvider(Color(0xff526478))
private val blue = Color(0xff174ea6)
private fun openPage(origin: String, path: String, day: LocalDate, event: String? = null): Action {
    val uri = Uri.parse(origin + path).buildUpon().appendQueryParameter("day", day.toString())
    if (event != null) uri.appendQueryParameter("event", event)
    return actionStartActivity(Intent(Intent.ACTION_VIEW, uri.build()))
}

@Composable
private fun AgendaList(shell:GlanceModifier, page:Agenda) {
    val layout = AgendaLayout.forSize(LocalSize.current)
    val dateFormat = DateTimeFormatter.ofPattern("EEE, d MMM")
    val timeFormat = DateTimeFormatter.ofPattern("HH:mm").withZone(page.zone)
    val calendar = openPage(page.origin, "/calendar", page.today)
    Column(shell) {
        Row(GlanceModifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically) {
            Column(GlanceModifier.defaultWeight().clickable(calendar)) {
                Text(page.name, maxLines=1, style=TextStyle(color=ink,fontWeight=FontWeight.Bold,fontSize=13.sp))
                Text(page.today.format(dateFormat),style=TextStyle(color=muted,fontSize=11.sp))
            }
            HeaderButton("↻","Refresh agenda",actionRunCallback<RefreshAgenda>())
            HeaderButton("+","Open calendar",calendar)
        }
        LazyColumn(GlanceModifier.fillMaxWidth().defaultWeight()) {
            for (index in 0..1) {
                val day = page.today.plusDays(index.toLong())
                val label = if (index==0) "Today" else "Tomorrow"
                val events = forDay(page.events,day,page.zone)
                item {
                    Text(label.uppercase()+" · "+day.format(dateFormat),
                        GlanceModifier.fillMaxWidth().background(if(index==0) Color(0xffdceaff) else Color(0xffe3ede8)).padding(4.dp),
                        style=TextStyle(color=ink,fontWeight=FontWeight.Bold,fontSize=12.sp))
                }
                if (events.isEmpty()) item {
                    Text("No events scheduled "+label.lowercase()+".",GlanceModifier.padding(5.dp),
                        style=TextStyle(color=muted,fontSize=12.sp))
                }
                items(events.take(35)) { e ->
                    val time = if(e.allDay) "All day" else {
                        val from = if (e.start.atZone(page.zone).toLocalDate()<day) "00:00" else timeFormat.format(e.start)
                        val until = if(e.end.atZone(page.zone).toLocalDate()>day) "24:00" else timeFormat.format(e.end)
                        from+" – "+until
                    }
                    Column(GlanceModifier.fillMaxWidth().clickable(openPage(page.origin,"/calendar",day,e.id)).padding(5.dp)) {
                        Text(time+if(e.important) "  ★" else "",style=TextStyle(color=ColorProvider(blue),fontSize=12.sp))
                        Text(e.title, maxLines=layout.textLines+1,style=TextStyle(color=ink,fontSize=14.sp))
                        if(layout.textLines>0 && e.location.isNotBlank())
                            Text(e.location,maxLines=1,style=TextStyle(color=muted,fontSize=12.sp))
                    }
                }
                if(events.size>35) item {
                    Text("View all ("+events.size+")",GlanceModifier.fillMaxWidth().clickable(openPage(page.origin,"/agenda",day)).padding(6.dp),
                        style=TextStyle(color=ColorProvider(blue)))
                }
            }
        }
    }
}

@Composable
private fun HeaderButton(label: String, description: String, action: Action) {
    Box(GlanceModifier.width(if (LocalSize.current.width < 230.dp) 24.dp else 36.dp).height(
        if (LocalSize.current.height < AgendaLayout.Standard.minimum.height) 23.dp else 36.dp).clickable(action)
        .semantics { contentDescription = description }, contentAlignment = Alignment.Center) {
        Text(label, style = TextStyle(color = ColorProvider(blue), fontSize = 18.sp))
    }
}
