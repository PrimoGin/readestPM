package com.bilingify.readest

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Choreographer
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * readestPM's welcome screen (readestPM or readestPMG?), drawn by Android
 * itself so it is on screen from the window's first frame, while the WebView
 * loads the books part behind it. The page sends what the screen looks like
 * (colours, font, bird, words) after each start through `window.pmWelcome`
 * (src/pm/nativeWelcome.ts); until it has done so once, the page shows its own
 * welcome screen (src/pm/AppChooser.tsx) instead.
 */
object NativeWelcome {
    private const val TAG = "NativeWelcome"
    private const val PREFS = "pm_welcome"
    private const val KEY = "look"
    // Written by readestPMG (ReadestMore.kt): "update".
    private const val REQUEST = "request"

    // Longest wait for the WebView before the entrance plays anyway, and for
    // the books part after "Read books" before the screen goes anyway.
    private const val ENTRANCE_WAIT_MS = 900L
    private const val BOOKS_WAIT_MS = 8000L

    // none: not shown this start; showing; settled (entrance over); closed.
    @Volatile var state = "none"
        private set

    private val main = Handler(Looper.getMainLooper())
    private var activity = WeakReference<Activity>(null)
    private var view: WelcomeView? = null
    private var back: OnBackPressedCallback? = null
    private var appContext: Context? = null
    private var booksReady = false
    private var waitingForBooks = false

    /** In onCreate, after super.onCreate: shows the screen on a plain start. */
    fun show(activity: ComponentActivity, savedInstanceState: Bundle?) {
        appContext = activity.applicationContext
        state = "none"
        // Not when the activity comes back after a rotation or process death,
        // nor when another app sent a book or a link to read.
        if (savedInstanceState != null) return
        val action = activity.intent?.action
        if (action != null && action != Intent.ACTION_MAIN) return
        val look = load(activity) ?: return
        val welcome = try {
            WelcomeView(activity, look, onChoose = ::choose, onSettled = ::settled)
        } catch (e: Exception) {
            Log.w(TAG, "Welcome screen not shown", e)
            return
        }
        (activity.window.decorView as ViewGroup).addView(
            welcome,
            ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        this.activity = WeakReference(activity)
        view = welcome
        state = "showing"
        StartupTimes.welcome = System.currentTimeMillis()
        booksReady = false
        waitingForBooks = false
        // Added last, so it is asked first: Back opens the books, as before.
        back = object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = choose(WelcomeView.Choice.BOOKS)
        }.also { activity.onBackPressedDispatcher.addCallback(activity, it) }
        // Creating the WebView keeps the main thread busy for a moment, so the
        // entrance starts once it exists (webViewCreated), or after the wait.
        main.postDelayed({ view?.enter() }, ENTRANCE_WAIT_MS)
    }

    /** From onWebViewCreate: the page can talk to the screen from now on. */
    fun webViewCreated(webView: WebView) {
        if (appContext == null) appContext = webView.context.applicationContext
        webView.addJavascriptInterface(Bridge, "pmWelcome")
        if (view == null) return
        // Two frames after the WebView went in, when the main thread is free.
        val choreographer = Choreographer.getInstance()
        choreographer.postFrameCallback { choreographer.postFrameCallback { view?.enter() } }
    }

    private fun choose(choice: WelcomeView.Choice) {
        if (state == "closed" || state == "none") return
        when (choice) {
            WelcomeView.Choice.BOOKS -> {
                if (booksReady) {
                    close()
                } else if (!waitingForBooks) {
                    waitingForBooks = true
                    view?.waitForBooks()
                    main.postDelayed({ if (waitingForBooks) close() }, BOOKS_WAIT_MS)
                }
            }
            WelcomeView.Choice.MANGA -> {
                val host = activity.get() ?: return close()
                try {
                    host.startActivity(
                        Intent().setClassName(host, "eu.kanade.tachiyomi.ui.main.MainActivity")
                    )
                    // Gone behind readestPMG's own screen, not before it.
                    main.postDelayed({ close(fade = false) }, 400)
                } catch (e: Exception) {
                    Log.w(TAG, "readestPMG is not in this build", e)
                    view?.look?.let { Toast.makeText(host, it.text.mangaFailed, Toast.LENGTH_LONG).show() }
                    close()
                }
            }
        }
    }

    private fun settled() {
        if (state != "showing") return
        state = "settled"
    }

    private fun close(fade: Boolean = true) {
        if (state == "closed" || state == "none") return
        state = "closed"
        waitingForBooks = false
        back?.remove()
        back = null
        val gone = view
        view = null
        gone?.leave(fade) { (gone.parent as? ViewGroup)?.removeView(gone) }
    }

    private fun load(context: Context): WelcomeView.Look? = try {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
            ?.let { WelcomeView.Look.parse(JSONObject(it)) }
    } catch (e: Exception) {
        Log.w(TAG, "Saved welcome look not read", e)
        null
    }

    /** `window.pmWelcome` in the page. Called off the main thread; public for the WebView. */
    object Bridge {
        @JavascriptInterface
        fun state(): String = state

        /** The books part is drawn: "Read books" can go straight there. */
        @JavascriptInterface
        fun ready() {
            main.post {
                booksReady = true
                if (waitingForBooks) close()
            }
        }

        /** What readestPMG asked for when it closed (its update card), once. */
        @JavascriptInterface
        fun takeRequest(): String {
            val prefs = appContext?.getSharedPreferences(PREFS, Context.MODE_PRIVATE) ?: return ""
            val request = prefs.getString(REQUEST, null) ?: return ""
            prefs.edit().remove(REQUEST).apply()
            return request
        }

        /** What the screen looks like, for the next start. */
        @JavascriptInterface
        fun save(json: String): Boolean {
            val context = appContext ?: return false
            return try {
                val parsed = JSONObject(json)
                val look = WelcomeView.Look.parse(parsed) // refuses what it cannot draw
                context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(KEY, parsed.toString()).apply()
                BootColor.save(context, look.page)
                true
            } catch (e: Exception) {
                Log.w(TAG, "Welcome look not saved", e)
                false
            }
        }
    }
}
