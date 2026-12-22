package com.bilingify.readest

import android.app.Activity
import android.app.Application
import android.os.Build
import android.os.Bundle
import android.util.Log

/**
 * Asks for the screen's fastest refresh rate (120 Hz on the Mate 80) in every
 * window of the app, readestPMG's too. Some phones keep apps they do not know
 * at 60 Hz unless the app asks; the system may still say no, then nothing
 * changes. Same resolution only, so the picture is never resized.
 */
object HighRefresh : Application.ActivityLifecycleCallbacks {
    private var listening = false

    fun start(activity: Activity) {
        ask(activity)
        if (!listening) {
            listening = true
            activity.application.registerActivityLifecycleCallbacks(this)
        }
    }

    private fun ask(activity: Activity) {
        try {
            val display = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                activity.display
            } else {
                @Suppress("DEPRECATION")
                activity.windowManager.defaultDisplay
            } ?: return
            val now = display.mode
            val fastest = display.supportedModes
                .filter {
                    it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight
                }
                .maxByOrNull { it.refreshRate } ?: return
            val attributes = activity.window.attributes
            if (attributes.preferredDisplayModeId == fastest.modeId) return
            attributes.preferredDisplayModeId = fastest.modeId
            activity.window.attributes = attributes
            Log.i("HighRefresh", "Asked for ${fastest.refreshRate} Hz (now ${now.refreshRate} Hz)")
        } catch (e: Exception) {
            Log.w("HighRefresh", "Could not ask for a faster refresh rate", e)
        }
    }

    override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = ask(activity)
    override fun onActivityResumed(activity: Activity) = ask(activity)
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivityStopped(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}
