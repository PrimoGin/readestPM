package com.bilingify.readest

import android.app.Activity
import android.content.Context
import android.graphics.drawable.ColorDrawable
import android.webkit.WebView

/**
 * The welcome screen's background colour, kept from the last start, so the
 * window and the WebView show that colour from the first frame instead of
 * the splash grey and then black while the page loads. Saved with the rest of
 * the welcome screen's look (NativeWelcome).
 */
object BootColor {
    private const val PREFS = "pm_boot"
    private const val KEY = "bg"
    // The dark welcome screen, for the very first start.
    private const val FALLBACK = 0xFF10141B.toInt()

    private fun color(context: Context): Int =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY, FALLBACK)

    fun paintWindow(activity: Activity) {
        activity.window.setBackgroundDrawable(ColorDrawable(color(activity)))
    }

    fun paintWebView(webView: WebView) {
        webView.setBackgroundColor(color(webView.context))
    }

    fun save(context: Context, argb: Int) {
        // Opaque only: a see-through window would show what is behind the app.
        val opaque = argb or 0xFF000000.toInt()
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt(KEY, opaque).apply()
    }
}
