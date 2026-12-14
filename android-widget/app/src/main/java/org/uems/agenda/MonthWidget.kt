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
import androidx.glance.state.PreferencesGlanceStateDefinition
import androidx.glance.text.*
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter

class AgendaReceiver : GlanceAppWidgetReceiver() { override val glanceAppWidget = AgendaWidget() }

private val offsetKey = intPreferencesKey("calendar-month-offset")
private val refreshKey = longPreferencesKey("calendar-refresh")
private val destination = ActionParameters.Key<Int>("month-offset")

class SelectMonth : ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
        updateAppWidgetState(context, glanceId) { state ->
            state[offsetKey] = parameters[destination] ?: 0
            state[refreshKey] = System.nanoTime()
        }
        AgendaWidget().update(context, glanceId)
    }
}

internal suspend fun refreshCalendars(context: Context) {
    for (id in GlanceAppWidgetManager(context).getGlanceIds(AgendaWidget::class.java)) {
        updateAppWidgetState(context, id) { it[refreshKey] = System.nanoTime() }
        AgendaWidget().update(context, id)
    }
}

internal fun monthWeeks(month: YearMonth): List<List<LocalDate>> {
    val first = month.atDay(1)
    val leading = first.dayOfWeek.value % 7
    val start = first.minusDays(leading.toLong())
    val weeks = (leading + month.lengthOfMonth() + 6) / 7
    return (0 until weeks * 7).map { start.plusDays(it.toLong()) }.chunked(7)
}

private data class Chip(val id: String, val title: String, val color: Color)
private data class Day(val count: Int, val chips: List<Chip>)
private data class CalendarPage(
    val month: YearMonth, val today: LocalDate, val origin: String,
    val canCreate: Boolean, val days: Map<LocalDate, Day>
)
private data class Request(val offset: Int, val refresh: Long)
private fun request(prefs: Preferences) = Request(prefs[offsetKey] ?: 0, prefs[refreshKey] ?: 0L)
private data class Result(val page: CalendarPage? = null, val message: String = "")

private fun fetch(context: Context, offset: Int): Result {
    val (origin, token) = Device(context).read() ?: return Result(message = "Connect this widget in UEMS Settings.")
    val connection = widgetConnection(origin, token)
    try {
        connection.outputStream.use { it.write(JSONObject().put("monthOffset", offset).toString().toByteArray()) }
        when (connection.responseCode) {
            401, 403 -> {
                Device(context).clearIfPaired(origin, token)
                return Result(message = "Reconnect this widget in UEMS Settings.")
            }
            200 -> Unit
            else -> return Result(message = "Calendar unavailable. Tap to retry.")
        }
        val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        val dates = json.getJSONObject("days")
        val days = dates.keys().asSequence().associate { key ->
            val day = dates.getJSONObject(key)
            val items = day.getJSONArray("items")
            LocalDate.parse(key) to Day(day.getInt("count"), (0 until items.length()).map {
                val item = items.getJSONObject(it)
                val color = Color(android.graphics.Color.parseColor(item.getString("color")))
                Chip(item.getString("id"), item.getString("title"), color)
            })
        }
        return Result(CalendarPage(YearMonth.from(LocalDate.parse(json.getString("month"))),
            LocalDate.parse(json.getString("today")), origin, json.getBoolean("can_create"), days))
    } finally { connection.disconnect() }
}

// Glance composes each launcher size separately. Share reads only for this widget session.
private class MonthReader(private val context: Context) {
    private val mutex = Mutex()
    private var cached: Pair<Request, Result>? = null
    suspend fun read(key: Request): Result = mutex.withLock {
        cached?.takeIf { it.first == key }?.second ?: withContext(Dispatchers.IO) {
            try { fetch(context, key.offset) }
            catch (_: java.io.IOException) { Result(message = "Calendar unavailable. Tap to retry.") }
            catch (_: Exception) { Result(message = "Open UEMS Settings to reconnect the widget.") }
        }.also { cached = key to it }
    }
}

internal enum class MonthLayout(val minimum: DpSize, val textLines: Int) {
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
    override val sizeMode = SizeMode.Responsive(MonthLayout.entries.map { it.minimum }.toSet())

    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val initialKey = request(getAppWidgetState(context, PreferencesGlanceStateDefinition, id))
        val reader = MonthReader(context)
        val initial = reader.read(initialKey)
        provideContent {
            val key = request(currentState<Preferences>())
            key(key) {
                var result by remember { mutableStateOf(if (key == initialKey) initial else Result(message = "Loading calendar…")) }
                LaunchedEffect(key) { result = reader.read(key) }
                val page = result.page
                val shell = GlanceModifier.fillMaxSize().cornerRadius(16.dp).background(Color(0xfff5f8ff)).padding(5.dp)
                if (page != null) MonthGrid(shell, page, key.offset)
                else Box(shell.clickable(monthAction(key.offset)), contentAlignment = Alignment.Center) {
                    Text(result.message, style = TextStyle(color = ink, fontSize = 14.sp))
                }
            }
        }
    }
}

private val ink = ColorProvider(Color(0xff1c293a))
private val muted = ColorProvider(Color(0xff526478))
private val blue = Color(0xff174ea6)
private fun monthAction(offset: Int) = actionRunCallback<SelectMonth>(
    actionParametersOf(destination to offset.coerceIn(-1200, 1200)))
private fun openPage(origin: String, path: String, day: LocalDate, event: String? = null): Action {
    val uri = Uri.parse(origin + path).buildUpon().appendQueryParameter("day", day.toString())
    if (event != null) uri.appendQueryParameter("event", event)
    return actionStartActivity(Intent(Intent.ACTION_VIEW, uri.build()))
}

@Composable
private fun MonthGrid(shell: GlanceModifier, page: CalendarPage, offset: Int) {
    val size = LocalSize.current
    val lines = MonthLayout.forSize(size).textLines
    Column(shell) {
        Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(page.month.format(DateTimeFormatter.ofPattern(if (lines == 0) "MMM yy" else "MMMM yyyy")),
                GlanceModifier.defaultWeight().clickable(monthAction(0)), maxLines = 1,
                style = TextStyle(color = ink, fontWeight = FontWeight.Bold, fontSize = if (lines == 0) 15.sp else 19.sp))
            HeaderButton("‹", "Previous month", monthAction(offset - 1))
            HeaderButton("›", "Next month", monthAction(offset + 1))
            if (page.canCreate) HeaderButton("+", "New event", openPage(page.origin, "/calendar",
                if (YearMonth.from(page.today) == page.month) page.today else page.month.atDay(1), "new"))
        }
        Row(GlanceModifier.fillMaxWidth()) {
            for (name in listOf("S","M","T","W","T","F","S"))
                Text(name, GlanceModifier.defaultWeight(), style = TextStyle(color = muted, fontSize = 10.sp, textAlign = TextAlign.Center))
        }
        for (week in monthWeeks(page.month)) {
            Row(GlanceModifier.defaultWeight().fillMaxWidth()) {
                for (date in week) {
                    val day = page.days[date]
                    val today = date == page.today
                    Column(GlanceModifier.defaultWeight().fillMaxHeight().padding(1.dp)
                        .background(if (today) Color(0xffd4e3ff) else Color.White)
                        .clickable(openPage(page.origin, "/today", date)), horizontalAlignment = Alignment.Horizontal.CenterHorizontally) {
                        val label = date.dayOfMonth.toString() + if (lines == 0 && day != null) "•" else ""
                        Text(label, maxLines = 1, style = TextStyle(fontSize = if (lines == 0) 11.sp else 13.sp,
                            fontWeight = if (today || day != null) FontWeight.Bold else FontWeight.Normal,
                            color = if (today) ColorProvider(blue) else if (date.month != page.month.month) muted else ink))
                        if (day != null) for ((index, chip) in day.chips.take(lines).withIndex()) {
                            val luminance = android.graphics.Color.luminance(android.graphics.Color.rgb(
                                (chip.color.red*255).toInt(), (chip.color.green*255).toInt(), (chip.color.blue*255).toInt()))
                            val overflow = if (index == lines - 1 && day.count > lines) "+${day.count-lines} " else ""
                            Text(overflow + chip.title, GlanceModifier.fillMaxWidth().background(chip.color)
                                .clickable(openPage(page.origin, "/agenda", date, chip.id)).padding(horizontal = 1.dp),
                                maxLines = 1, style = TextStyle(fontSize = 10.sp,
                                    color = ColorProvider(if (luminance > 0.18f) Color.Black else Color.White)))
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HeaderButton(label: String, description: String, action: Action) {
    Box(GlanceModifier.width(if (LocalSize.current.width < 230.dp) 24.dp else 36.dp).height(
        if (LocalSize.current.height < MonthLayout.Standard.minimum.height) 23.dp else 36.dp).clickable(action)
        .semantics { contentDescription = description }, contentAlignment = Alignment.Center) {
        Text(label, style = TextStyle(color = ColorProvider(blue), fontSize = 18.sp))
    }
}
