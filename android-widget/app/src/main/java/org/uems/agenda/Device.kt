package org.uems.agenda

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.net.URI
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal fun secureOrigin(input: String, usbDebug: Boolean = false): String {
    if (usbDebug && input.trim().trimEnd('/') == "http://127.0.0.1:5173") return "http://127.0.0.1:5173"
    val uri = URI(input.trim())
    require(uri.scheme == "https" && uri.host != null && uri.userInfo == null)
    require(uri.path.isNullOrEmpty() || uri.path == "/")
    require(uri.query == null && uri.fragment == null)
    val origin = "https://" + uri.rawAuthority
    require(!restrictWorkspace || origin in hostedOrigins)
    return origin
}

internal class Device(private val context: Context) {
    private val prefs = context.getSharedPreferences("pairing", Context.MODE_PRIVATE)
    private val alias = "uems-widget-access"
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    fun pair(address: String, code: String) = synchronized(Device::class.java) {
        val origin = secureOrigin(address, BuildConfig.DEBUG)
        require(code.matches(Regex("[a-f0-9]{64}")))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        val encrypted = cipher.doFinal(code.toByteArray())
        prefs.edit().putString("origin", origin).putString("iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
            .putString("token", Base64.encodeToString(encrypted, Base64.NO_WRAP)).apply()
        registerAgenda(context)
    }
    fun read(): Pair<String,String>? {
        val origin = prefs.getString("origin", null) ?: return null
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, Base64.decode(prefs.getString("iv", ""), Base64.DEFAULT)))
        return origin to String(cipher.doFinal(Base64.decode(prefs.getString("token", ""), Base64.DEFAULT)))
    }
    fun clearIfPaired(origin: String, token: String) = synchronized(Device::class.java) {
        if (read() == (origin to token)) clear()
    }
    fun clear() { prefs.edit().clear().apply() }
}
