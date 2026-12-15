package com.readest.native_bridge

import android.app.Activity
import android.app.Application
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle

/**
 * Switches between the launcher icons the manifest declares as activity
 * aliases, once the app leaves the screen: some launchers close an app whose
 * icon changes while it is open.
 */
object AppIcon : Application.ActivityLifecycleCallbacks {
    private val ICONS = listOf("Bunting", "Kingfisher", "Swallow")
    private const val PREFIX = "com.readest.icon."
    private var wanted: String? = null
    private var listening = false

    fun request(activity: Activity, name: String) {
        require(name in ICONS) { "No icon $name" }
        wanted = name
        if (listening) return
        listening = true
        activity.application.registerActivityLifecycleCallbacks(this)
    }

    private fun apply(context: Context) {
        val name = wanted ?: return
        wanted = null
        val manager = context.packageManager
        fun component(icon: String) = ComponentName(context.packageName, PREFIX + icon)
        fun isOn(icon: String) = when (manager.getComponentEnabledSetting(component(icon))) {
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            // As the manifest has it.
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> icon == ICONS[0]
            else -> false
        }
        fun set(icon: String, on: Boolean) {
            if (isOn(icon) == on) return
            manager.setComponentEnabledSetting(
                component(icon),
                if (on) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.DONT_KILL_APP
            )
        }
        // The new one first, so there is always an icon to open the app with.
        set(name, true)
        ICONS.filter { it != name }.forEach { set(it, false) }
    }

    override fun onActivityStopped(activity: Activity) {
        if (activity.isChangingConfigurations) return
        try {
            apply(activity.applicationContext)
        } catch (e: Exception) {
            android.util.Log.w("AppIcon", "The launcher icon did not change", e)
        }
    }

    override fun onActivityCreated(activity: Activity, state: Bundle?) {}
    override fun onActivityStarted(activity: Activity) {}
    override fun onActivityResumed(activity: Activity) {}
    override fun onActivityPaused(activity: Activity) {}
    override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) {}
    override fun onActivityDestroyed(activity: Activity) {}
}
