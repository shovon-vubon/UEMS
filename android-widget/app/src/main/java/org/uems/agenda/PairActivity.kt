package org.uems.agenda

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject
import android.os.Bundle
import android.text.InputType
import android.view.WindowManager
import android.widget.*
import kotlinx.coroutines.*

class PairActivity: Activity() {
    private val scope = MainScope()
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if (intent.action == Intent.ACTION_VIEW && intent.data?.scheme == "uems-widget" && intent.data?.host == "setup") {
            setupFromWorkspace()
            return
        }
        val layout = setupLayout()
        val title = TextView(this).apply { setText(R.string.pair_title); textSize=24f }
        val address = EditText(this).apply { setHint(R.string.workspace_address); inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI }
        val token = EditText(this).apply { setHint(R.string.pair_code); inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        val status = TextView(this)
        val pair = Button(this).apply { setText(R.string.pair_widget); setOnClickListener {
            try { Device(this@PairActivity).pair(address.text.toString(), token.text.toString().trim()); token.text.clear()
                pin(status); refresh() }
            catch (_: Exception) { status.setText(R.string.invalid_pair) }
        } }
        val device = Device(this)
        val paired = runCatching { device.read() != null }.getOrDefault(false)
        layout.addView(title)
        if (paired) {
            layout.addView(Button(this).apply {
                setText(R.string.refresh_widget)
                setOnClickListener {
                    scope.launch {
                        try {
                            refreshCalendars(applicationContext)
                            status.setText(R.string.refresh_requested)
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            status.setText(R.string.refresh_failed)
                        }
                    }
                }
            })
            layout.addView(Button(this).apply { text = "Add to home screen"; setOnClickListener { pin(status) } })
            layout.addView(Button(this).apply {
                setText(R.string.disconnect)
                setOnClickListener {
                    device.clear()
                    scope.launch { try { refreshCalendars(applicationContext) } finally { recreate() } }
                }
            })
        } else {
            listOf(address,token,pair).forEach { layout.addView(it) }
        }
        layout.addView(status)
    }

    private fun setupLayout(): LinearLayout {
        val spacing = (16 * resources.displayMetrics.density).toInt()
        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(spacing, spacing, spacing, spacing)
        }
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(layout) })
        return layout
    }

    private fun pin(status: TextView) {
        val manager = AppWidgetManager.getInstance(this)
        val provider = ComponentName(this, AgendaReceiver::class.java)
        val requested = manager.isRequestPinAppWidgetSupported && manager.requestPinAppWidget(provider, null, null)
        status.text = if (requested) "Confirm placement on your home screen."
                      else "Touch and hold your home screen, choose Widgets, then " + getString(R.string.app_name) + "."
    }

    private fun setupFromWorkspace() {
        val status = TextView(this).apply { textSize = 18f }
        val layout = setupLayout()
        layout.addView(status)
        val origin = runCatching { secureOrigin(intent.getStringExtra("origin").orEmpty(), BuildConfig.DEBUG) }.getOrNull()
        val ticket = intent.getStringExtra("ticket").orEmpty()
        if (origin == null || !Regex("[a-f0-9-]{36}").matches(ticket)) {
            status.text = "Open widget setup from workspace Settings."
            return
        }
        status.text = origin
        val add = Button(this).apply { text = "Add to home screen" }
        layout.addView(add)
        fun connect() {
            add.isEnabled = false
            scope.launch {
                try {
                    val token = withContext(Dispatchers.IO) {
                        val connection = widgetConnection(origin, setup = true)
                        try {
                            connection.outputStream.use { it.write(JSONObject().put("ticket",ticket).toString().toByteArray()) }
                            JSONObject(connection.inputStream.bufferedReader().use { it.readText() }).getString("token")
                        } finally { connection.disconnect() }
                    }
                    Device(this@PairActivity).pair(origin,token)
                    intent = Intent(this@PairActivity, PairActivity::class.java)
                    refresh()
                    pin(status)
                    add.setOnClickListener { pin(status) }
                } catch (_: Exception) {
                    status.text = "Setup could not finish. Open Settings in your workspace and try again."
                } finally { add.isEnabled = true }
            }
        }
        val manager = AppWidgetManager.getInstance(this)
        val existing = manager.getAppWidgetIds(ComponentName(this, AgendaReceiver::class.java)).isNotEmpty()
        if (existing || runCatching { Device(this).read() != null }.getOrDefault(true)) {
            status.text = "Connect your agenda widget to " + origin + "?"
            add.setOnClickListener { connect() }
        } else {
            add.setOnClickListener { connect() }
            connect()
        }
    }
    private fun refresh() { scope.launch { refreshCalendars(applicationContext) } }
}
