package org.uems.agenda

import android.app.Activity
import android.os.Bundle
import android.text.InputType
import android.view.WindowManager
import android.widget.*
import androidx.glance.appwidget.updateAll
import kotlinx.coroutines.*

class PairActivity: Activity() {
    private val scope = MainScope()
    override fun onDestroy() { scope.cancel(); super.onDestroy() }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val layout = LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; setPadding(32,80,32,32) }
        val title = TextView(this).apply { setText(R.string.pair_title); textSize=24f }
        val address = EditText(this).apply { setHint(R.string.workspace_address); inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI }
        val token = EditText(this).apply { setHint(R.string.pair_code); inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        val status = TextView(this)
        val pair = Button(this).apply { setText(R.string.pair_widget); setOnClickListener {
            try { Device(this@PairActivity).pair(address.text.toString(), token.text.toString().trim()); token.text.clear()
                status.setText(R.string.paired_message); refresh() }
            catch (_: Exception) { status.setText(R.string.invalid_pair) }
        } }
        val remove = Button(this).apply { setText(R.string.disconnect); setOnClickListener {
            Device(this@PairActivity).clear(); status.setText(R.string.disconnected_message); refresh()
        } }
        listOf(title,address,token,pair,remove,status).forEach { layout.addView(it) }
        setContentView(layout)
    }
    private fun refresh() { scope.launch { AgendaWidget().updateAll(applicationContext) } }
}
