package org.uems.agenda

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.*
import androidx.glance.action.clickable
import androidx.glance.appwidget.*
import androidx.glance.appwidget.action.*
import androidx.glance.layout.*
import androidx.glance.appwidget.lazy.LazyColumn
import androidx.glance.text.*
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.URL
import java.net.HttpURLConnection
import java.time.*
import java.time.format.DateTimeFormatter

class AgendaReceiver: GlanceAppWidgetReceiver() { override val glanceAppWidget = AgendaWidget() }
class RefreshAgenda: ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: androidx.glance.action.ActionParameters) {
        AgendaWidget().update(context, glanceId)
    }
}
private data class Entry(val id:String,val title:String,val start:Instant,val end:Instant?,val allDay:Boolean,val color:String)
private data class Agenda(val origin:String="",val zone:ZoneId=ZoneId.systemDefault(),val entries:List<Entry> = emptyList(),val status:String="",val canCreate:Boolean=false)
private fun fetch(context:Context):Agenda {
    val (origin,token) = Device(context).read() ?: return Agenda(status="Pair this device in 11 Inf Div HQ.")
    val connection = URL(secureOrigin(origin, BuildConfig.DEBUG)+"/api/widget").openConnection() as HttpURLConnection
    return try {
        connection.requestMethod="POST"; connection.instanceFollowRedirects=false; connection.doOutput=true
        connection.connectTimeout=5000; connection.readTimeout=5000
        connection.setRequestProperty("Content-Type","application/json")
        connection.setRequestProperty("Authorization","Bearer "+token)
        connection.outputStream.use { it.write("{}".toByteArray()) }
        when (connection.responseCode) {
            401, 403 -> {
                Device(context).clearIfPaired(origin, token)
                return Agenda(status="Pair this device again.")
            }
            200 -> Unit
            else -> return Agenda(status="Reconnect to refresh your agenda.")
        }
        val data=JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        val events=data.getJSONArray("events")
        Agenda(origin, ZoneId.of(data.getString("zone")), (0 until events.length()).map { i ->
            val e=events.getJSONObject(i)
            Entry(e.getString("id"),e.getString("title"),Instant.parse(e.getString("starts")),e.optString("ends").takeIf { it.isNotEmpty() }?.let { Instant.parse(it) },e.optBoolean("all_day"),e.getString("color"))
        }, canCreate=data.optBoolean("can_create"))
    } finally { connection.disconnect() }
}
class AgendaWidget: GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val agenda=withContext(Dispatchers.IO) { try { fetch(context) } catch (_:Exception) { Agenda(status="Reconnect to refresh your agenda.") } }
        provideContent {
            val ink = ColorProvider(Color(0xff181818))
            val white = ColorProvider(Color.White)
            val today = LocalDate.now(agenda.zone)
            val clock = DateTimeFormatter.ofPattern("h:mm a")
            val rows = mutableListOf<Pair<LocalDate, Entry?>>()
            for (entry in agenda.entries) {
                val day = maxOf(today, entry.start.atZone(agenda.zone).toLocalDate())
                rows.add(day to entry)
            }
            if (rows.none { it.first == today }) rows.add(0, today to null)
            Column(GlanceModifier.fillMaxSize().cornerRadius(24.dp).background(Color(0xfff1f1f1)).padding(12.dp)) {
                Row(GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(today.format(DateTimeFormatter.ofPattern("MMMM")),
                        modifier = GlanceModifier.defaultWeight().clickable(actionRunCallback<RefreshAgenda>()).padding(8.dp),
                        style = TextStyle(color = ink, fontSize = 20.sp, fontWeight = FontWeight.Bold))
                    if (agenda.canCreate) {
                        val create = Intent(Intent.ACTION_VIEW, Uri.parse(agenda.origin + "/calendar?event=new&day=" + today))
                        Box(GlanceModifier.size(width = 56.dp, height = 36.dp).cornerRadius(18.dp)
                            .background(Color.Black).clickable(actionStartActivity(create)), contentAlignment = Alignment.Center) {
                            Text("+", style = TextStyle(color = white, fontSize = 25.sp))
                        }
                    }
                }
                LazyColumn(GlanceModifier.fillMaxWidth()) {
                    items(rows.size) { index ->
                        val (day, entry) = rows[index]
                        val isToday = day == today
                        Row(GlanceModifier.fillMaxWidth().padding(vertical = 5.dp)) {
                            var badge = GlanceModifier.size(42.dp)
                            if (isToday) badge = badge.cornerRadius(21.dp).background(Color.Black)
                            if (index == 0 || rows[index - 1].first != day) {
                                Column(badge, horizontalAlignment = Alignment.CenterHorizontally,
                                    verticalAlignment = Alignment.CenterVertically) {
                                    val label = if (isToday) white else ink
                                    Text(day.format(DateTimeFormatter.ofPattern(if (isToday) "EEEEE" else "EEE")),
                                        style = TextStyle(color = label, fontSize = 12.sp))
                                    Text(day.dayOfMonth.toString(), style = TextStyle(color = label, fontSize = 16.sp))
                                }
                            } else Spacer(GlanceModifier.width(42.dp))
                            Spacer(GlanceModifier.width(8.dp))
                            val color = entry?.let { Color(android.graphics.Color.parseColor(it.color)) } ?: Color(0xffe2e2e2)
                            val foreground = if (android.graphics.Color.luminance(android.graphics.Color.rgb(
                                (color.red * 255).toInt(), (color.green * 255).toInt(), (color.blue * 255).toInt())) > 0.18f) ink else white
                            var card = GlanceModifier.defaultWeight().cornerRadius(14.dp).background(color)
                            if (entry != null) {
                                val uri = Uri.parse(agenda.origin + "/agenda").buildUpon()
                                    .appendQueryParameter("event", entry.id).appendQueryParameter("day", day.toString()).build()
                                card = card.clickable(actionStartActivity(Intent(Intent.ACTION_VIEW, uri)))
                            } else {
                                card = card.clickable(actionRunCallback<RefreshAgenda>())
                            }
                            Column(card.padding(horizontal = 12.dp, vertical = 9.dp)) {
                                Text(entry?.title ?: agenda.status.ifEmpty { "Nothing scheduled" },
                                    maxLines = 2, style = TextStyle(color = foreground, fontSize = 15.sp))
                                if (entry != null && !entry.allDay) {
                                    val start = entry.start.atZone(agenda.zone)
                                    val end = entry.end?.atZone(agenda.zone)
                                    val format = DateTimeFormatter.ofPattern("MMM d, h:mm a")
                                    val time = start.format(if (start.toLocalDate() == day) clock else format) +
                                        (end?.let { " – " + it.format(if (it.toLocalDate() == day) clock else format) } ?: "")
                                    Text(time, style = TextStyle(color = foreground, fontSize = 13.sp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
