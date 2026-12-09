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
import androidx.glance.text.*
import androidx.glance.unit.ColorProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import java.time.*
import java.time.format.DateTimeFormatter

class AgendaReceiver: GlanceAppWidgetReceiver() { override val glanceAppWidget = AgendaWidget() }
class RefreshAgenda: ActionCallback {
    override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: androidx.glance.action.ActionParameters) {
        AgendaWidget().update(context, glanceId)
    }
}
private data class Entry(val id:String,val title:String,val start:Instant,val priority:String,val color:String)
private data class Agenda(val origin:String="",val zone:ZoneId=ZoneId.systemDefault(),val entries:List<Entry> = emptyList(),val status:String="")
private fun fetch(context:Context):Agenda {
    val (origin,token) = Device(context).read() ?: return Agenda(status="Pair this device in UEMS Agenda.")
    val connection = URL(origin+"/api/widget").openConnection() as HttpsURLConnection
    return try {
        connection.requestMethod="POST"; connection.instanceFollowRedirects=false; connection.doOutput=true
        connection.connectTimeout=5000; connection.readTimeout=5000
        connection.setRequestProperty("Content-Type","application/json")
        connection.setRequestProperty("Authorization","Bearer "+token)
        connection.outputStream.use { it.write("{}".toByteArray()) }
        if(connection.responseCode!=200) return Agenda(status="Open UEMS Agenda to check pairing.")
        val data=JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        val events=data.getJSONArray("events")
        Agenda(origin, ZoneId.of(data.getString("zone")), (0 until events.length()).map { i ->
            val e=events.getJSONObject(i)
            Entry(e.getString("id"),e.getString("title"),Instant.parse(e.getString("starts")),e.getString("priority"),e.getString("color"))
        })
    } finally { connection.disconnect() }
}
class AgendaWidget: GlanceAppWidget() {
    override suspend fun provideGlance(context: Context, id: GlanceId) {
        val agenda=withContext(Dispatchers.IO) { try { fetch(context) } catch (_:Exception) { Agenda(status="Reconnect to refresh your agenda.") } }
        provideContent {
            Column(modifier=GlanceModifier.fillMaxSize().background(Color(0xfff5f8f3)).padding(12.dp)) {
                val ink=ColorProvider(Color(0xff173f32))
                Text(LocalDate.now(agenda.zone).format(DateTimeFormatter.ofPattern("EEE, d MMM")),style=TextStyle(color=ink,fontSize=18.sp,fontWeight=FontWeight.Bold))
                if(agenda.entries.isEmpty()) Text(agenda.status.ifEmpty { "No upcoming events." },style=TextStyle(color=ink))
                agenda.entries.forEach { event ->
                    val date=event.start.atZone(agenda.zone)
                    val uri=Uri.parse(agenda.origin+"/agenda").buildUpon().appendQueryParameter("event",event.id).appendQueryParameter("day",date.toLocalDate().toString()).build()
                    Row(modifier=GlanceModifier.fillMaxWidth().clickable(actionStartActivity(Intent(Intent.ACTION_VIEW,uri))).padding(vertical=3.dp)) {
                        Text("● ",style=TextStyle(color=ColorProvider(Color(android.graphics.Color.parseColor(event.color)))))
                        Text(date.format(DateTimeFormatter.ofPattern("EEE HH:mm"))+" · "+event.title+(if(event.priority!="Normal") " · "+event.priority else ""),maxLines=2,style=TextStyle(color=ink))
                    }
                }
                Text("Refresh",modifier=GlanceModifier.clickable(actionRunCallback<RefreshAgenda>()).padding(5.dp),style=TextStyle(color=ink,fontWeight=FontWeight.Bold))
            }
        }
    }
}
