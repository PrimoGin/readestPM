package com.bilingify.readest

import android.os.Build
import android.os.Process
import android.os.SystemClock
import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * When the app's process, its window and its WebView started, for the
 * startup log in Settings (src/pm/startupLog.ts), as `window.pmStartup`.
 * Epoch milliseconds; nothing else is shared with the page.
 */
object StartupTimes {
    @Volatile var activity = 0L
    @Volatile var webView = 0L
    @Volatile var welcome = 0L
    @Volatile var welcomeEntrance = 0L

    private fun process(): Long =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            System.currentTimeMillis() -
                (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime())
        } else {
            0L
        }

    @JavascriptInterface
    fun times(): String = JSONObject()
        .apply {
            process().takeIf { it > 0 }?.let { put("process", it) }
            if (activity > 0) put("activity", activity)
            if (webView > 0) put("webView", webView)
            if (welcome > 0) put("welcome", welcome)
            if (welcomeEntrance > 0) put("welcomeEntrance", welcomeEntrance)
        }
        .toString()
}
