package com.bilingify.readest

import android.app.Activity
import android.content.Context
import android.graphics.drawable.ColorDrawable
import android.webkit.JavascriptInterface
import android.webkit.WebView

/**
 * The welcome screen's background colour, kept from the last start, so the
 * window and the WebView show that colour from the first frame instead of
 * the splash grey and then black while the page loads. The page saves it
 * through `window.pmBoot.save(argb)` (src/pm/bootCover.ts).
 */
object BootColor {
    private const val PREFS = "pm_boot"
    private const val KEY = "bg"
    // The dark welcome screen, for the very first start.
    const val FALLBACK = 0xFF10141B.toInt()

    @Volatile private var context: Context? = null

    fun color(context: Context): Int =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getInt(KEY, FALLBACK)

    fun paintWindow(activity: Activity) {
        context = activity.applicationContext
        activity.window.setBackgroundDrawable(ColorDrawable(color(activity)))
    }

    fun paintWebView(webView: WebView) {
        webView.setBackgroundColor(color(webView.context))
        webView.addJavascriptInterface(this, "pmBoot")
    }

    @JavascriptInterface
    fun save(argb: Int) {
        val ctx = context ?: return
        // Opaque only: a see-through window would show what is behind the app.
        val opaque = argb or 0xFF000000.toInt()
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt(KEY, opaque).apply()
    }
}
